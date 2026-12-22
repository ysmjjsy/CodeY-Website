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
import { createFileRoute, getRouteApi } from '@tanstack/react-router'
import { z } from 'zod'

import { MarketListPage } from '@/features/codey-market/components/market-list-page'

/* Trailing-underscore escape: this route's path is /products/codey/market,
   but it does not nest inside /products/codey — the product page is a leaf,
   not a layout, so nesting would render nothing. */
const marketSearchSchema = z.object({
  type: z.enum(['skill', 'mcp', 'plugin']).optional().catch(undefined),
  q: z.string().optional().catch(undefined),
  category: z.string().optional().catch(undefined),
  sort: z.enum(['featured', 'newest', 'updated']).optional().catch('featured'),
  page: z.number().int().positive().optional().catch(undefined),
})

const routeApi = getRouteApi('/products/codey_/market')

export const Route = createFileRoute('/products/codey_/market')({
  validateSearch: marketSearchSchema,
  component: CodeyMarketRoute,
})

function CodeyMarketRoute() {
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  return (
    <MarketListPage
      search={{
        type: search.type,
        q: search.q,
        category: search.category,
        sort: search.sort ?? 'featured',
        page: search.page ?? 1,
      }}
      onSearchChange={(next) => {
        void navigate({
          search: (prev) => ({ ...prev, ...next }),
          replace: true,
        })
      }}
    />
  )
}
