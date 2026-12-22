package codey_market

import (
	"fmt"
	"strconv"
	"strings"
)

// Strict semver as the contract requires: exactly MAJOR.MINOR.PATCH with
// non-negative integers and no leading zeros, no pre-release or build
// metadata in v1. Ordering is numeric, never lexicographic.
type semver struct {
	major, minor, patch int
}

func parseSemver(version string) (semver, error) {
	var result semver
	parts := strings.Split(version, ".")
	if len(parts) != 3 {
		return result, fmt.Errorf("version %q is not strict semver", version)
	}
	numbers := make([]int, 3)
	for i, part := range parts {
		if part == "" || len(part) > 9 {
			return result, fmt.Errorf("version %q is not strict semver", version)
		}
		for _, r := range part {
			if r < '0' || r > '9' {
				return result, fmt.Errorf("version %q is not strict semver", version)
			}
		}
		if len(part) > 1 && part[0] == '0' {
			return result, fmt.Errorf("version %q has leading zeros", version)
		}
		n, err := strconv.Atoi(part)
		if err != nil {
			return result, fmt.Errorf("version %q is not strict semver", version)
		}
		numbers[i] = n
	}
	return semver{major: numbers[0], minor: numbers[1], patch: numbers[2]}, nil
}

func validSemver(version string) bool {
	_, err := parseSemver(version)
	return err == nil
}

// compareSemver orders two valid semver strings: negative when a < b.
func compareSemver(a, b string) int {
	va, errA := parseSemver(a)
	vb, errB := parseSemver(b)
	if errA != nil || errB != nil {
		// Invalid versions are never supposed to reach comparison; order them
		// deterministically at the bottom rather than panic.
		return strings.Compare(a, b)
	}
	if va.major != vb.major {
		return va.major - vb.major
	}
	if va.minor != vb.minor {
		return va.minor - vb.minor
	}
	return va.patch - vb.patch
}
