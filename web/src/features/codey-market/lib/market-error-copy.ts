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
import { MARKET_ERROR_MARKET_OFFLINE, MARKET_ERROR_NOT_FOUND } from '../api'

export interface MarketErrorCopy {
  title: string
  description: string
}

const OFFLINE_COPY: MarketErrorCopy = {
  title: 'The extension marketplace is offline',
  description:
    'The marketplace service is not available right now. Please try again later.',
}

const NOT_FOUND_COPY: MarketErrorCopy = {
  title: 'Extension not found',
  description: 'It may have been unpublished or removed.',
}

/** Copy for a failed catalog load: offline is a service state, everything
    else is treated as a connectivity problem the visitor can retry. */
export function marketListErrorCopy(code?: string): MarketErrorCopy {
  if (code === MARKET_ERROR_MARKET_OFFLINE) return OFFLINE_COPY
  return {
    title: 'The marketplace could not be loaded',
    description: 'Check your connection and try again.',
  }
}

/** Copy for a failed detail load. A removed or unlisted listing reads as
    not found rather than as a network failure. */
export function marketDetailErrorCopy(code?: string): MarketErrorCopy {
  if (code === MARKET_ERROR_MARKET_OFFLINE) return OFFLINE_COPY
  if (code === MARKET_ERROR_NOT_FOUND) return NOT_FOUND_COPY
  return {
    title: 'This extension could not be loaded',
    description: 'It may have been unpublished, or the connection failed.',
  }
}
