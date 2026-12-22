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
/**
 * The two groups of the docs center. `codeguys` is the platform; `codey` is
 * one product that runs on it. Titles and paragraphs are i18n keys, held here
 * so the sidebar, the index, and each section page read the same source.
 */

export type DocSection = {
  slug: string
  group: 'codeguys' | 'codey'
  title: string
  summary: string
  paragraphs: string[]
}

export const DOC_SECTIONS: DocSection[] = [
  {
    slug: 'gateway',
    group: 'codeguys',
    title: 'What CodeGuys is',
    summary: 'One gateway in front of many model providers.',
    paragraphs: [
      'CodeGuys sits between your application and the model providers. Your code talks to one endpoint, and the gateway decides which upstream answers, how the request is billed, and what happens when a provider fails.',
      'The providers behind it include OpenAI, Claude, Gemini, and several dozen more. Adding one is a channel configuration, not a change to the code that calls the gateway.',
    ],
  },
  {
    slug: 'getting-started',
    group: 'codeguys',
    title: 'Getting started',
    summary: 'From an empty account to a first request.',
    paragraphs: [
      "Create an account, then open the console. Add a channel for the provider you want to call and give it that provider's key. The gateway checks the key before it accepts traffic on the channel.",
      "Create an API key for your own application, copy the base URL shown in the console, and send a request in the provider's usual format. The path does not change between providers; the channel does.",
    ],
  },
  {
    slug: 'api',
    group: 'codeguys',
    title: 'Calling the API',
    summary: 'The protocols the gateway accepts.',
    paragraphs: [
      "The gateway accepts the request formats your tools already speak, including the OpenAI, Claude, and Gemini chat routes. Point the tool's base URL at CodeGuys and use the key you created; leave the rest of the tool alone.",
      'Streaming, tool calls, and embeddings pass through where the upstream supports them. When a provider and the route you called disagree, the gateway reports that mismatch instead of silently dropping the field.',
    ],
  },
  {
    slug: 'billing',
    group: 'codeguys',
    title: 'Billing and quotas',
    summary: 'How usage turns into a charge.',
    paragraphs: [
      'Each model carries a price, and every settled request writes a usage record against it. You can read that record per key, per user, and per model, which is also what the rankings are built from.',
      'Quotas cap how far a key or a user can go. A request that would pass the cap is refused before it reaches the provider, so the bill stops where you set it.',
    ],
  },
  {
    slug: 'codey',
    group: 'codey',
    title: 'What CodeY is',
    summary: 'Desktop Bots for real work.',
    paragraphs: [
      'CodeY is a desktop app made of persistent Bots. Each Bot keeps its own conversation, memory, permissions, and deliverables across restarts. You give it work in a thread, approve consequential actions when they appear, and open the finished files in the same workspace. Bots can also work in group conversations, take delegated work, or continue on a paired device.',
      'CodeY is not another gateway. It can use a local model, an official model after sign-in, or a provider you configure yourself. Sign-in is optional; local models and custom providers work without an account.',
    ],
  },
  {
    slug: 'codey-install',
    group: 'codey',
    title: 'Installing CodeY',
    summary: 'Desktop builds and running from source.',
    paragraphs: [
      'Download a packaged build and open a project folder. The desktop app runs the Bot runtime in the same process; there is no separate daemon to install or manage.',
      'Building from source needs Node.js, pnpm, and Rust, plus the system libraries the desktop shell asks for. The build produces the desktop application.',
    ],
  },
  {
    slug: 'codey-models',
    group: 'codey',
    title: 'Connecting CodeY to models',
    summary: 'Local, official, or your own provider.',
    paragraphs: [
      'Choose a local model, sign in for official models, or add your own provider with its API key. Sign-in is optional; local models and custom providers work without a CodeGuys account.',
      'If you do use a CodeGuys key, its existing billing, quotas, and provider routing apply. Changing a price or a channel there changes what that key can spend and which provider answers it.',
    ],
  },
  {
    slug: 'codey-runtime',
    group: 'codey',
    title: 'Threads, runs, and recovery',
    summary: 'Durable threads and checkpoints.',
    paragraphs: [
      'Every conversation is a durable thread. A submitted message becomes a run, and the transcript is the source of truth for what the model sees and what the interface shows. File changes keep checkpoints so a discarded branch can be restored.',
      'The runtime lives inside the desktop process. Threads can continue across restarts, and work can be queued, handed to the background, or resumed from its recorded state.',
    ],
  },
  {
    slug: 'codey-collaboration',
    group: 'codey',
    title: 'Bots working together',
    summary: 'Threads, delegation, and group conversations.',
    paragraphs: [
      'CodeY can split work across threads, spawn short-lived subagents, delegate work to another Bot, run scheduled tasks, and hold group conversations with bounded replies. Paired devices can read work and approve once, but administrative actions stay on the desktop.',
      'Each thread owns its transcript and run state. Delegation keeps the target Bot’s own trust mode, and a group conversation runs under a declared policy instead of a fixed summarizing host.',
    ],
  },
  {
    slug: 'codey-plugins',
    group: 'codey',
    title: 'Plugins and connections',
    summary: 'Extend the desktop, with exact consent.',
    paragraphs: [
      'Plugins add skills, artifact lenses, connectors, and channel adapters. Installation consent is bound to the exact plugin bytes; opening a file never grants write access, and a connection means an MCP server rather than a channel account.',
      'Official and local plugins share the same capability seams. A consequential action still waits at the approval card, and permission rules remember only what the card actually showed.',
    ],
  },
]

export const DOC_GROUPS = [
  {
    id: 'codeguys',
    title: 'CodeGuys',
    description: 'The unified API gateway.',
  },
  {
    id: 'codey',
    title: 'CodeY',
    description: 'Desktop Bots for real work',
  },
] as const
