/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import {
  AiBrain01Icon,
  ApiIcon,
  BookOpenIcon,
  CloudIcon,
  CodeIcon,
  ConnectIcon,
  Download01Icon,
  FileExportIcon,
  FileTextIcon,
  GlobeIcon,
  Image01Icon,
  KeyIcon,
  Link01Icon,
  MailIcon,
  MessageSquareIcon,
  MonitorIcon,
  MusicNote01Icon,
  NoteIcon,
  PuzzleIcon,
  RobotIcon,
  Search01Icon,
  ShieldIcon,
  SparklesIcon,
  TextIcon,
  Video01Icon,
  Wrench01Icon,
  ZapIcon,
} from '@hugeicons/core-free-icons'

/**
 * Catalog icon identifiers map onto the already-installed Hugeicons free
 * set. Anything unknown — including identifiers future publishers invent —
 * falls back to the kind-neutral puzzle piece, so a bad string can never
 * blank a card.
 */
const MARKET_ICON_MAP: Record<string, typeof PuzzleIcon> = {
  sparkles: SparklesIcon,
  search: Search01Icon,
  download: Download01Icon,
  export: FileExportIcon,
  ai: AiBrain01Icon,
  brain: AiBrain01Icon,
  api: ApiIcon,
  cloud: CloudIcon,
  code: CodeIcon,
  connect: ConnectIcon,
  globe: GlobeIcon,
  'file-text': FileTextIcon,
  monitor: MonitorIcon,
  'message-square': MessageSquareIcon,
  image: Image01Icon,
  key: KeyIcon,
  link: Link01Icon,
  mail: MailIcon,
  music: MusicNote01Icon,
  note: NoteIcon,
  robot: RobotIcon,
  shield: ShieldIcon,
  text: TextIcon,
  video: Video01Icon,
  wrench: Wrench01Icon,
  zap: ZapIcon,
  book: BookOpenIcon,
  puzzle: PuzzleIcon,
}

export const MARKET_ICON_NAMES = Object.keys(MARKET_ICON_MAP)

export function marketIcon(icon?: string): typeof PuzzleIcon {
  if (!icon) return PuzzleIcon
  const normalized = icon.trim().toLowerCase()
  return Object.hasOwn(MARKET_ICON_MAP, normalized)
    ? MARKET_ICON_MAP[normalized]
    : PuzzleIcon
}
