# Suica Saver

> Track your Suica, Pasmo or ICOCA balance manually on your TREK dashboard — book charges and spends, and get warned before it runs low at the gate.

![Suica Saver in TREK](docs/screenshot.png)

## What it does

Suica Saver adds a compact **sidebar widget** to the TREK dashboard that mirrors
the balance of your prepaid Japanese IC card. There is no official API for these
cards, so the plugin is a deliberately simple, fully manual companion: after you
top up a card at the station, tap the **+¥1,000** or **+¥3,000** chip; after a
ride or a konbini run, book the expense through the inline **− Spend** field. If
the real card and the widget ever drift apart, the small **Set balance** link
lets you correct the stored amount to whatever the card reader shows.

It's for anyone who rides trains in Japan on a stored-value card and wants an
at-a-glance reminder to recharge — without an app, an account, or scanning the
card. The widget shows the current balance in yen (no decimals, locale-aware
thousands separator), the configured card type as a chip, and — once the balance
drops below your threshold — a red **low** warning pill plus a red balance, so
you know to recharge before you're stuck at the ticket gate. Every booking is
confirmed with a toast and recorded in a small ledger (kind, amount, resulting
balance, timestamp); the balance never goes below ¥0. The UI is localized in
German and English and follows TREK's light and dark theme.

## Screenshots

![The widget in light theme with a healthy Suica balance, and in dark theme with a Pasmo balance below the warning threshold](docs/screenshot.png)

Left: light theme, a healthy Suica balance. Right: dark theme, a Pasmo balance
below the warning threshold — the amount turns red and the **low** pill appears.
Both cards show the top-up chips, the inline **− Spend** action, and the
**Set balance** correction link.

## Permissions

TREK shows this list to the admin at activation. Suica Saver requests exactly
**one** permission and makes **no** network requests — it declares no
`http:outbound` permission and no egress hosts, so nothing ever leaves your TREK
instance.

| Permission | Why this plugin needs it |
|---|---|
| `db:own` | Read/write access to the plugin's **own** private SQLite database — never TREK's core database. It stores the per-user balance and a small booking ledger (each charge, spend and correction with its amount, resulting balance and timestamp). This is the only place the plugin keeps state, and it is what lets your balance persist between visits. |

## Setup

There is no external setup — no API key, no account, no service to connect.

1. Install **Suica Saver** from the TREK plugin registry (Admin → Plugins →
   Discover) and activate it. It requests only `db:own`.
2. Optional per-user settings:
   - **Karte / card type** — Suica, Pasmo, ICOCA or other. Only changes the
     chip label shown in the widget.
   - **Warnschwelle (¥) / low threshold** — the balance below which the low
     warning appears. Defaults to ¥1,000 when left empty.

   Note: on TREK 3.2.0, user-scoped settings are not yet delivered to plugin
   backends, so the widget falls back to the defaults (Suica, ¥1,000) until a
   TREK version surfaces them to the server.
3. Open the dashboard: the **IC-Karte** widget appears in the sidebar. Set your
   current card balance once via **Set balance**, then book top-ups and expenses
   as they happen.

## Compatibility

- Requires **TREK >=3.2.0** (`>=3.2.0 <4.0.0`).
- No native modules, no external service, no paid API — fully local and offline.

## Support

- Issues & questions: https://github.com/fbnlrz/suica-saver/issues
- Source & changelog: https://github.com/fbnlrz/suica-saver

## License


MIT — see [LICENSE](./LICENSE).


<sub>This is a community plugin. It is not maintained or endorsed by the TREK core team.

MIT — see [LICENSE](LICENSE).


[![Ko-fi](https://img.shields.io/badge/Ko--fi-Support%20me-FF00FF?logo=kofi&logoColor=white)](https://ko-fi.com/fbnlrz) [![Buy Me A Coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-Japan%202027-00FFFF?logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/fbnlrz)

