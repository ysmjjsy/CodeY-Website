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
  Boxes,
  ClipboardCheck,
  Monitor,
  Server,
  ScrollText,
} from 'lucide-react'

import { sections } from '@/features/cloud-admin/constants'

import type { SidebarView } from '../types'

const icons = {
  plans: Boxes,
  reviews: ClipboardCheck,
  instances: Monitor,
  nodes: Server,
  events: ScrollText,
}
export const CLOUD_ADMIN_VIEW: SidebarView = {
  id: 'cloud-admin',
  pathPattern: /^\/cloud-admin(\/|$)/,
  parent: { to: '/dashboard/overview', label: 'Back to Dashboard' },
  getNavGroups: (t) => [
    {
      id: 'cloud-management',
      title: t('Cloud resources'),
      items: Object.entries(sections).map(([id, labelKey]) => ({
        title: t(labelKey),
        url: `/cloud-admin/${id}`,
        icon: icons[id as keyof typeof icons],
      })),
    },
  ],
}
