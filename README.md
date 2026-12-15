# Kurir

A small self-hosted mail server (postfix, dovecot, rspamd) with a simple web UI to manage domains, mailboxes and aliases. Development notes are in [CONTRIBUTING.md](CONTRIBUTING.md).

## Install

Requirements: Docker with compose, a reverse proxy that gets TLS certificates (e.g. Caddy), and a hosting provider that lets you set reverse DNS.

| Service       | Ports        | Domain              | Certificate                        |
| ------------- | ------------ | ------------------- | ---------------------------------- |
| postfix       | 25, 465, 587 | `mail.example.com`  | `mail.example.com`, from the proxy |
| dovecot       | 993, 4190    | `mail.example.com`  | `mail.example.com`, from the proxy |
| app           | 3000         | `admin.example.com` | none, the proxy terminates TLS     |
| reverse proxy | 80, 443      | both                | obtains both                       |

Each port can be changed in `.env` (`POSTFIX_SMTP_PORT`, `DOVECOT_IMAPS_PORT`, `DOVECOT_MANAGESIEVE_PORT`, `APP_PORT`, …).

1. **DNS for the server** (once):
   - `A` record `mail.example.com` → server IP (and `AAAA` if you use IPv6)
   - `A` record `admin.example.com` → server IP
   - Reverse DNS (PTR) of the server IP → `mail.example.com`, set at your hosting provider
2. **Reverse proxy**: proxy `https://admin.example.com` to the app port (pass `X-Forwarded-For`) and get a TLS certificate for `mail.example.com`, which postfix and dovecot use.
3. **Config**: `cp .env.example .env` and fill it in. Point `CERT_DIR` to the folder holding `mail.example.com.crt` and `.key` (for Caddy in Docker, inside its data volume).

4. **First sign-in**: open `https://admin.example.com` and create the admin account. There are no passwords: sign in with a passkey (add one under Settings) or a sign-in link sent by email. Until a mail server is set under Settings → Email, links go to the log: `docker compose logs app`. To send through this server, create a mailbox such as `noreply@example.com` and enter host `postfix`, port 587, its address and password.

**Backups** (not included):

- volume `kurir_postgres`: database
- volume `kurir_mail`: emails
- volume `kurir_redis`: DKIM keys (without them you must publish new DKIM records after a restore)

**Upgrading from Mailcore**: volumes are now called `kurir_*` and the compose project `mail`. Stop the old stack (`docker compose -p mailcore down`, without `-v`), then copy each old volume to its new name before `docker compose up -d`. Check `docker volume ls` for the old prefix (`mailcore_` by default):

```sh
old=mailcore
for v in postgres redis mail rspamd postfix-queue; do
  docker volume create kurir_$v
  docker run --rm -v ${old}_$v:/from:ro -v kurir_$v:/to alpine cp -a /from/. /to/
done
```

The old volumes stay as a backup; remove them once everything works. Alternatively keep them by setting `POSTGRES_VOLUME=mailcore_postgres` etc. in `.env`. The old `MAILCORE_*` variables keep working; new names are `MAIL_HOSTNAME`, `CERT_DIR` and `IMAGE_TAG`.

**Migrating**: create domains and mailboxes in the UI, copy mail with [imapsync](https://imapsync.lamiral.info/), switch MX records last.

## Defaults

Variables can be changed in `.env` (see [.env.example](.env.example)), then `docker compose up -d`. A wrong value stops the service with a message; see `docker compose logs <service>`.

- Mailboxes may only send as their own address and aliases forwarding to them. Plus addressing works (`jane+shop@` → `jane@`).
- Spam: score ≥ 6 goes to Junk, ≥ 15 is rejected (`RSPAMD_SPAM_REJECT_SCORE`). Greylisting off (`RSPAMD_GREYLISTING`).
- rspamd uses its own DNS resolver (unbound), because blocklists like Spamhaus refuse shared resolvers.
- Junk and Trash emptied after 30 days (`DOVECOT_AUTO_DELETE_DAYS`, 0 = never).
- Full-text search index (English and German). New mail is indexed on delivery; existing mail on its first search, or all at once with `docker compose exec dovecot doveadm index -A -q '*'`.
- Mail filters (Sieve): users manage their own rules from a mail app with ManageSieve (port 4190, STARTTLS), e.g. Thunderbird with the Sieve add-on or Roundcube. They run on delivery, after the spam check.
- Mailbox limit 5 GB (`APP_DEFAULT_MAILBOX_GB`), changeable per mailbox.
- Sign-in: passkeys or emailed sign-in links (valid 15 minutes, work once). Changing your email or passkeys asks you to confirm it's you (passkey or emailed code) unless you signed in within the last 10 minutes.
- DKIM: 2048-bit key per domain. A domain only goes live once its DKIM record is found in DNS; that's also the proof of ownership.

## Known limitations

- No SRS: forwarding to external addresses may be rejected by strict SPF/DMARC senders.
- Deleting a domain or mailbox keeps its mail on disk.
- No auto-reply / vacation in the UI yet.

## License

[AGPL-3.0](LICENSE)
