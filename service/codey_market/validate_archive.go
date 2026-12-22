package codey_market

import (
	"archive/tar"
	"archive/zip"
	"bytes"
	"compress/gzip"
	"errors"
	"fmt"
	"io"
	"os"
	"strings"
	"unicode/utf8"
)

// Archive safety scanning. Packages are never executed or extracted on the
// server: validation walks entries, measures real decompressed bytes, and
// rejects anything a desktop extractor could be tricked by. Compressed sizes,
// declared lengths, and filenames are never trusted; every limit below is
// enforced on measured data.
//
// Shared rules for both formats:
//   - paths must be relative, portable (forward slashes), and free of dot
//     segments, drive letters, backslashes, control characters, and empty
//     segments
//   - no symlinks, hardlinks, devices, fifos, sockets, or other non-regular
//     entries
//   - no native executables or shared libraries, detected by magic bytes
//     rather than by file name
//   - no duplicate paths, including pairs that differ only by case
//   - total unpacked bytes and file count stay within the contract caps

type archiveEntry struct {
	Path       string
	IsDir      bool
	nonRegular bool
}

type archiveScan struct {
	entries []archiveEntry
	report  *ValidationReport
}

func newValidationReport() *ValidationReport {
	return &ValidationReport{Valid: true, Errors: []ValidationItem{}, Warnings: []ValidationItem{}, Extracted: map[string]any{}}
}

// normalizeArchivePath validates one archive member path and returns its
// cleaned form. Directory entries keep their trailing slash.
func normalizeArchivePath(name string) (string, bool) {
	if name == "" || len(name) > 1024 || strings.Count(name, "/") > 64 || !utf8.ValidString(name) || strings.ContainsAny(name, `:\<>"|?*`) {
		return "", false
	}
	for _, r := range name {
		if r < 0x20 || r == 0x7f {
			return "", false
		}
	}
	for segment := range strings.SplitSeq(strings.TrimSuffix(name, "/"), "/") {
		if segment == "" || strings.HasSuffix(segment, ".") || strings.HasSuffix(segment, " ") {
			return "", false
		}
	}
	return name, true
}

func caseFoldKey(p string) string {
	return strings.ToUpper(strings.TrimSuffix(p, "/"))
}

func (scan *archiveScan) checkPaths() {
	seen := make(map[string]string, len(scan.entries))
	explicit := make(map[string]bool, len(scan.entries))
	for _, entry := range scan.entries {
		name := strings.TrimSuffix(entry.Path, "/")
		if explicit[name] {
			scan.report.addError("duplicate-path", "archive", "archive contains the same path twice", entry.Path)
			continue
		}
		explicit[name] = true
		// A parent may be implicit. A file cannot also be a directory and
		// the spelling of every parent must agree even on case-folding hosts.
		if entry.IsDir {
			name += "/"
		}
		for i := range len(name) {
			if name[i] != '/' && i != len(name)-1 {
				continue
			}
			part := name[:i+1]
			key := caseFoldKey(part)
			if other, found := seen[key]; found && part != other {
				scan.report.addError("case-colliding-path", "archive", "archive paths conflict after case folding", entry.Path)
				break
			}
			seen[key] = part
		}
	}
}

// magicSniffingReader copies at most four leading bytes while measuring.
type magicSniffingReader struct {
	reader io.Reader
	magic  []byte
}

func (m *magicSniffingReader) Read(p []byte) (int, error) {
	n, err := m.reader.Read(p)
	if len(m.magic) < 4 && n > 0 {
		need := 4 - len(m.magic)
		m.magic = append(m.magic, p[:min(need, n)]...)
	}
	return n, err
}

func looksNativeBinary(magic []byte) bool {
	if len(magic) < 4 {
		return false
	}
	// ELF
	if magic[0] == 0x7f && magic[1] == 'E' && magic[2] == 'L' && magic[3] == 'F' {
		return true
	}
	// Mach-O 32/64, both endiannesses, plus universal fat binaries.
	be := uint32(magic[0])<<24 | uint32(magic[1])<<16 | uint32(magic[2])<<8 | uint32(magic[3])
	switch be {
	case 0xfeedface, 0xfeedfacf, 0xcefaedfe, 0xcffaedfe, 0xcafebabe:
		return true
	}
	// Windows PE executables start with the MZ DOS stub.
	if magic[0] == 'M' && magic[1] == 'Z' {
		return true
	}
	return false
}

// measureEntry drains one regular member, returning the real decompressed
// size and up to four leading bytes for magic sniffing.
func measureEntry(reader io.Reader) (int64, []byte, error) {
	sniffer := &magicSniffingReader{reader: reader}
	written, err := io.Copy(io.Discard, io.LimitReader(sniffer, LimitUnpackedBytes+1))
	return written, sniffer.magic, err
}

// rejectNativeMember flags native executables and shared libraries. Plugins
// may legitimately bundle helper binaries, so for them the finding is a
// warning the publisher acknowledges; skills are prompt-only packages where
// a native payload is almost certainly a mistake and stays an error.
func rejectNativeMember(report *ValidationReport, path string, magic []byte, warnOnly bool) {
	if !looksNativeBinary(magic) {
		return
	}
	if warnOnly {
		report.addWarning("native-sidecar", "archive", "entry is a native executable or shared library; make sure the desktop runtime can load it", path)
		return
	}
	report.addError("native-sidecar", "archive", "entry is a native executable or shared library, which skill packages must not contain", path)
}

// scanZip reads the central directory and measures every member. ReaderAt is
// required by the zip format; callers pass the on-disk staging file, so even
// the maximum package size never enters memory.
func scanZip(ra io.ReaderAt, size int64, report *ValidationReport) (*archiveScan, error) {
	reader, err := zip.NewReader(ra, size)
	if err != nil {
		report.addError("archive-unreadable", "archive", "not a readable zip archive", "")
		return nil, errors.New("zip open failed")
	}
	scan := &archiveScan{report: report}
	var totalMeasured int64
	if len(reader.File) > LimitUnpackedFiles {
		report.addError("too-many-files", "archive", "archive exceeds entry count limit", "")
		return nil, errors.New("archive entry limit")
	}
	for _, fh := range reader.File {
		clean, ok := normalizeArchivePath(fh.Name)
		if !ok {
			report.addError("unsafe-path", "archive", "path is absolute, traverses outside the root, or is not portable", fh.Name)
			continue
		}
		info := fh.FileInfo()
		mode := info.Mode()
		entry := archiveEntry{Path: clean, IsDir: info.IsDir()}
		if mode&os.ModeSymlink != 0 {
			report.addError("symlink", "archive", "links are not allowed", clean)
			continue
		}
		if entry.IsDir {
			scan.entries = append(scan.entries, entry)
			continue
		}
		if !mode.IsRegular() {
			report.addError("non-regular-entry", "archive", "special files and device nodes are not allowed", clean)
			continue
		}
		if mode.Perm()&0o111 != 0 {
			report.addWarning("executable-bits", "archive", "entry carries executable permission bits", clean)
		}
		rc, openErr := fh.Open()
		if openErr != nil {
			report.addError("archive-unreadable", "archive", "member cannot be decompressed", clean)
			continue
		}
		written, magic, copyErr := measureEntry(io.LimitReader(rc, LimitUnpackedBytes-totalMeasured+1))
		_ = rc.Close()
		if copyErr != nil {
			report.addError("archive-unreadable", "archive", "member cannot be decompressed", clean)
			return nil, copyErr
		}
		totalMeasured += written
		if totalMeasured > LimitUnpackedBytes {
			report.addError("unpacked-too-large", "archive", fmt.Sprintf("archive decompresses beyond the %d byte limit", LimitUnpackedBytes), clean)
			return nil, errors.New("archive byte limit")
		}
		rejectNativeMember(report, clean, magic, false)
		scan.entries = append(scan.entries, entry)
	}
	scan.checkPaths()
	return scan, nil
}

// scanTGZ streams the tar through gzip once. No random access is needed, so
// memory stays bounded regardless of package size.
func scanTGZ(ra io.ReaderAt, size int64, report *ValidationReport) (*archiveScan, error) {
	section := io.NewSectionReader(ra, 0, size)
	gzipReader, err := gzip.NewReader(section)
	if err != nil {
		report.addError("archive-unreadable", "archive", "not a readable gzip stream", "")
		return nil, errors.New("gzip open failed")
	}
	defer gzipReader.Close()
	scan := &archiveScan{report: report}
	bounded := &io.LimitedReader{R: gzipReader, N: LimitUnpackedBytes + (8 << 20)}
	tarReader := tar.NewReader(bounded)
	count := 0
	var totalMeasured int64
	for {
		header, err := tarReader.Next()
		if errors.Is(err, io.EOF) {
			// tar can finish before gzip has checked its trailer. Permit only
			// tar block padding after the end marker, never another archive.
			var padding [4096]byte
			for {
				n, readErr := bounded.Read(padding[:])
				if bounded.N == 0 || (readErr != nil && readErr != io.EOF) || len(bytes.Trim(padding[:n], "\x00")) != 0 {
					report.addError("archive-unreadable", "archive", "invalid gzip trailer or trailing archive data", "")
					return nil, errors.New("invalid archive trailer")
				}
				if readErr == io.EOF {
					break
				}
			}
			break
		}
		if err != nil {
			report.addError("archive-unreadable", "archive", "tar stream is corrupt", "")
			return scan, errors.New("tar read failed")
		}
		count++
		if count > LimitUnpackedFiles {
			report.addError("too-many-files", "archive", "archive exceeds entry count limit", "")
			return nil, errors.New("archive entry limit")
		}
		clean, ok := normalizeArchivePath(header.Name)
		if !ok {
			report.addError("unsafe-path", "archive", "path is absolute, traverses outside the root, or is not portable", header.Name)
			// Drain the entry to keep the stream aligned.
			_, _ = io.Copy(io.Discard, tarReader)
			continue
		}
		entry := archiveEntry{Path: clean}
		switch header.Typeflag {
		case tar.TypeDir:
			entry.IsDir = true
		case tar.TypeReg, tar.TypeRegA:
		case tar.TypeSymlink:
			report.addError("non-regular-entry", "archive", "symlinks are not allowed in packages", clean)
			entry.nonRegular = true
		case tar.TypeLink:
			report.addError("non-regular-entry", "archive", "hard links are not allowed in packages", clean)
			entry.nonRegular = true
		default:
			report.addError("non-regular-entry", "archive", "devices, fifos, and other special entries are not allowed in packages", clean)
			entry.nonRegular = true
		}
		if header.Mode&0o111 != 0 && !entry.IsDir {
			report.addWarning("executable-bits", "archive", "entry carries executable permission bits", clean)
		}
		if entry.IsDir || entry.nonRegular {
			if _, err := io.Copy(io.Discard, tarReader); err != nil {
				report.addError("archive-unreadable", "archive", "tar stream is corrupt", clean)
			}
			scan.entries = append(scan.entries, entry)
			continue
		}
		written, magic, copyErr := measureEntry(tarReader)
		if copyErr != nil {
			report.addError("archive-unreadable", "archive", "tar stream is corrupt", clean)
			continue
		}
		totalMeasured += written
		if totalMeasured > LimitUnpackedBytes {
			report.addError("unpacked-too-large", "archive", fmt.Sprintf("archive decompresses beyond the %d byte limit", LimitUnpackedBytes), clean)
			return nil, errors.New("archive byte limit")
		}
		rejectNativeMember(report, clean, magic, true)
		scan.entries = append(scan.entries, entry)
	}
	scan.checkPaths()
	return scan, nil
}

// readZipMember decompresses one regular member fully. Only used for small
// metadata files (SKILL.md, package.json) after limits were enforced.
func readZipMember(ra io.ReaderAt, size int64, name string, capBytes int64) ([]byte, error) {
	reader, err := zip.NewReader(ra, size)
	if err != nil {
		return nil, err
	}
	for _, fh := range reader.File {
		clean, ok := normalizeArchivePath(fh.Name)
		if !ok || clean != name {
			continue
		}
		rc, err := fh.Open()
		if err != nil {
			return nil, err
		}
		defer rc.Close()
		data, err := io.ReadAll(io.LimitReader(rc, capBytes+1))
		if err != nil {
			return nil, err
		}
		if int64(len(data)) > capBytes {
			return nil, fmt.Errorf("member exceeds %d bytes", capBytes)
		}
		return data, nil
	}
	return nil, errors.New("member not found")
}

func readTGZMember(ra io.ReaderAt, size int64, name string, capBytes int64) ([]byte, error) {
	section := io.NewSectionReader(ra, 0, size)
	gzipReader, err := gzip.NewReader(section)
	if err != nil {
		return nil, err
	}
	defer gzipReader.Close()
	tarReader := tar.NewReader(gzipReader)
	for {
		header, err := tarReader.Next()
		if errors.Is(err, io.EOF) {
			return nil, errors.New("member not found")
		}
		if err != nil {
			return nil, err
		}
		clean, ok := normalizeArchivePath(header.Name)
		if !ok || clean != name {
			continue
		}
		data, err := io.ReadAll(io.LimitReader(tarReader, capBytes+1))
		if err != nil {
			return nil, err
		}
		if int64(len(data)) > capBytes {
			return nil, fmt.Errorf("member exceeds %d bytes", capBytes)
		}
		return data, nil
	}
}

// topLevelShape classifies the archive layout. When any file sits at the
// root the archive is a root layout (subdirectories are fine). Otherwise a
// valid wrapper layout has every entry inside exactly one top-level
// directory; zero files at all or several competing top-level directories
// are ambiguous and reported as mixed.
func topLevelShape(scan *archiveScan) (wrapper string, mixed bool) {
	wrapper = ""
	wrapperCount := 0
	rootFiles := 0
	wrappers := map[string]bool{}
	for _, entry := range scan.entries {
		trimmed := strings.TrimSuffix(entry.Path, "/")
		if trimmed == "" {
			continue
		}
		first, _, isNested := strings.Cut(trimmed, "/")
		if !isNested {
			if entry.IsDir {
				wrappers[first] = true
			} else {
				rootFiles++
			}
			continue
		}
		wrappers[first] = true
	}
	for key := range wrappers {
		wrapperCount++
		wrapper = key
	}
	if rootFiles > 0 {
		return "", false
	}
	if wrapperCount != 1 {
		return "", true
	}
	return wrapper, false
}
