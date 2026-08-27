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
thousands separator), your card type as a chip, the last booking you made, and —
once the balance drops below your threshold — a red **low** warning pill plus a
red balance, so you know to recharge before you're stuck at the ticket gate.

The moment a booking carries you across that threshold, TREK also sends you a
real notification, through whichever channels you have configured. It fires only
on the crossing itself, so spending again while already low will not nag you a
second time. Every booking is recorded in a small ledger (kind, amount, resulting
balance, timestamp) and written together with the new balance in a single
transaction, so the running total can never disagree with its own history. The
balance never goes below ¥0. The interface is localized in German and English and
follows TREK's theme, your chosen accent colour, density and reduced-motion
preference, on the desktop layout and inside TREK's phone shell alike.

## Screenshots

![The widget in light theme with a healthy Suica balance, and in dark theme with a Pasmo balance below the warning threshold](docs/screenshot.png)

Left: light theme, a healthy Suica balance, with the last booking shown beneath
the top-up chips. Right: dark theme, a Pasmo balance below the warning threshold
— the amount turns red and the **low** pill appears. Both cards show the top-up
chips, the inline **− Spend** action, and the **Set balance** correction link.

## Permissions

TREK shows this list to the admin at activation. Suica Saver makes **no** network
requests whatsoever: it declares no `http:outbound` permission and no egress
hosts, so nothing about your spending ever leaves your own TREK instance. All
three permissions below are host-brokered or local.

| Permission | Why this plugin needs it |
|---|---|
| `db:own` | Read/write access to the plugin's **own** private SQLite database — never TREK's core database. It stores the per-user balance and the booking ledger (each charge, spend and correction with its amount, resulting balance and timestamp). This is the only place the plugin keeps state, and it is what lets your balance persist between visits. |
| `notify:send` | Lets the plugin ask TREK to deliver the low-balance warning as a real notification. TREK forces the recipient to be you, the person who made the booking — the plugin cannot address anyone else, and it gains no ability to read your trips. |
| `hook:user-data` | Lets TREK call the plugin when you export or erase your account, so your IC-card balance and full spending history are included in the export and actually deleted with the account instead of being orphaned. Runs without an acting user and touches nothing but this plugin's own database. |

## Setup

There is no external setup — no API key, no account, no service to connect.

1. Install **Suica Saver** from the TREK plugin registry (Admin → Plugins →
   Discover) and activate it.
2. Optional per-user settings, under your own plugin settings:
   - **Karte / card type** — Suica, Pasmo, ICOCA or other. Sets the chip label on
     the widget and the card named in the low-balance notification.
   - **Warnschwelle (¥) / low threshold** — the balance below which the warning
     appears and the notification fires. Defaults to ¥1,000 when left empty.

   Both settings are per user, so everyone on the instance keeps their own card
   and their own threshold.
3. Open the dashboard: the **IC-Karte** widget appears in the sidebar. Set your
   current card balance once via **Set balance**, then book top-ups and expenses
   as they happen.

## What's new in 2.0

This release moves the plugin to TREK 4 and fixes a defect that had been quietly
present since the first version. Your card type and warning threshold are stored
per user, and per-user settings are never handed to a plugin's backend the way
instance-wide ones are — so both controls did nothing at all, and every user got
Suica and ¥1,000 no matter what they picked. They work now.

Alongside that: the low-balance notification described above is new, account
export and erasure now include your data, a booking and its ledger entry commit
together instead of one at a time, the widget refreshes itself while the
dashboard is open so a top-up booked on your phone shows up on your laptop, and
correcting the balance asks for confirmation first. The interface was rebuilt on
TREK's own design kit, which is why it now picks up your real accent colour
rather than a monochrome stand-in.

## Compatibility

- Requires **TREK 4.x** (`>=4.0.0 <5.0.0`). TREK 3.x instances stay on version
  1.0.0; the range is enforced at install and at activation.
- No native modules, no external service, no paid API — fully local and offline.

## Support

- Issues & questions: https://github.com/fbnlrz/suica-saver/issues
- Source & changelog: https://github.com/fbnlrz/suica-saver

## License

MIT — see [LICENSE](LICENSE).

<sub>This is a community plugin. It is not maintained or endorsed by the TREK core team.</sub>

[![Ko-fi](https://img.shields.io/badge/Ko--fi-Support%20me-FF00FF?logo=kofi&logoColor=white)](https://ko-fi.com/fbnlrz) [![Buy Me A Coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-Japan%202027-00FFFF?logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/fbnlrz)
