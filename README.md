# n8n-nodes-diffhook

This is an n8n community node. It lets you receive change-detection events from
[DiffHook](https://diffhook.com) directly inside your n8n workflows — no polling,
no glue code, no extra dashboard.

DiffHook monitors webpages, JSON APIs, RSS feeds, and sitemaps for changes,
runs an optional AI alert filter, and posts to a webhook when something matters.
This package wires that webhook into n8n as a first-class trigger.

[Installation](#installation) ·
[Operations](#operations) ·
[Credentials](#credentials) ·
[Compatibility](#compatibility) ·
[Resources](#resources)

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/)
in the n8n community nodes documentation.

```text
n8n-nodes-diffhook
```

## Operations

The package ships a single node:

### DiffHook Trigger

Add the **DiffHook Trigger** node to a workflow, configure it inline, and activate the
workflow. Activation auto-creates a DiffHook monitor pointed at the n8n webhook URL.
Deactivation deletes the monitor. You never leave n8n — only billing/upgrade goes to
diffhook.com.

Supported monitor types:

| Type        | Required fields                | Notable options                                                |
| ----------- | ------------------------------ | -------------------------------------------------------------- |
| **Webpage** | `Label`, `URL`                 | CSS selector, JS rendering                                     |
| **JSON API**| `Label`, `URL`, `JSON Selector`| Identity key, additions-only mode                              |
| **RSS**     | `Label`, `URL`                 | Max items, identity field (link / guid), keyword filters       |
| **Sitemap** | `Label`, `URL`                 | URL filter pattern                                             |

All types support these alert modes: `Any Change`, `Price Change`, `New Content`,
`Availability Change`, and `Custom (AI Prompt)`. The custom mode requires a plain-English
`Alert Prompt`.

## Credentials

Two modes are supported on the **DiffHook API** credential:

- **Anonymous (Free Tier)** — no sign-in required. The node identifies your n8n instance
  via `this.getInstanceId()` and exchanges it for a scoped token at
  `POST /api/n8n/install`. Free-tier limits apply (see [diffhook.com/pricing](https://diffhook.com/pricing)).
- **API Key** — paste a Client ID / Client Secret pair from the
  [DiffHook dashboard](https://diffhook.com/app). Use this once you upgrade or want
  the connector to attach to an existing team's monitors.

You can switch modes at any time by editing the credential.

## Compatibility

- Requires n8n `>= 1.0.0`
- Tested against DiffHook API v1

## Resources

- [DiffHook documentation](https://diffhook.com/docs)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/community-nodes/)
- [Issues / feature requests](https://github.com/kupalabs/n8n-nodes-diffhook/issues)

## License

[MIT](LICENSE)
