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

import { MarketDetailPage } from '@/features/codey-market/components/market-detail-page'

/* Both `codey_` and `market_` escape nesting: /products/codey/market/$slug
   renders on its own, replacing the list screen rather than stacking under
   the product page or inside the list. The search params carry the filters
   of the browse screen the visitor came from, purely so Back restores them. */
const detailSearchSchema = z.object({
  type: z.enum(['skill', 'mcp', 'plugin']).optional().catch(undefined),
  q: z.string().optional().catch(undefined),
  category: z.string().optional().catch(undefined),
  sort: z.enum(['featured', 'newest', 'updated']).optional().catch('featured'),
  page: z.number().int().positive().optional().catch(undefined),
})

const routeApi = getRouteApi('/products/codey_/market_/$slug')

export const Route = createFileRoute('/products/codey_/market_/$slug')({
  validateSearch: detailSearchSchema,
  component: CodeyMarketDetailRoute,
})

function CodeyMarketDetailRoute() {
  const { slug } = routeApi.useParams()
  const search = routeApi.useSearch()
  return (
    <MarketDetailPage
      slug={slug}
      search={{
        type: search.type,
        q: search.q,
        category: search.category,
        sort: search.sort,
        page: search.page,
      }}
    />
  )
}
