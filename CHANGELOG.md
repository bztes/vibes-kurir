# @bztes/vibes-mailcore

## 0.8.1

### Patch Changes

- [`5e1c80b`](https://github.com/bztes/vibes-kurir/commit/5e1c80be6e4eea35ad2e742d6c457220f86494c8) Thanks [@bztes](https://github.com/bztes)! - Sign-in now uses @bztes/vibes-pwdless

## 0.8.0

### Minor Changes

- [`567d102`](https://github.com/bztes/vibes-kurir/commit/567d102728505db9416528758210f7b05dc52674) Thanks [@bztes](https://github.com/bztes)! - Rename `APP_ORIGIN` to `ORIGIN` in `.env`

### Patch Changes

- [`41e3ff8`](https://github.com/bztes/vibes-kurir/commit/41e3ff88e42d9e4314223b9efbb7dc47ca8920bb) Thanks [@bztes](https://github.com/bztes)! - New Account page for email and passkeys.

- [`e1b6259`](https://github.com/bztes/vibes-kurir/commit/e1b6259721f8239876119fb6d8311814d3f6922c) Thanks [@bztes](https://github.com/bztes)! - Choose TLS or STARTTLS for the mail server; STARTTLS is required with a login

## 0.7.1

### Patch Changes

- [`a5b6ce2`](https://github.com/bztes/vibes-kurir/commit/a5b6ce2f12883bebf821a5e198ecb23936144db9) Thanks [@bztes](https://github.com/bztes)! - Fix database upgrade failing when removing old two-factor credentials

## 0.7.0

### Minor Changes

- [`5f3e642`](https://github.com/bztes/vibes-kurir/commit/5f3e642878f1c36cab5813b2516c95f0365132de) Thanks [@bztes](https://github.com/bztes)! - Sign in with passkeys or an emailed sign-in link; passwords and two-factor codes are gone

- [`5f3e642`](https://github.com/bztes/vibes-kurir/commit/5f3e642878f1c36cab5813b2516c95f0365132de) Thanks [@bztes](https://github.com/bztes)! - Set the mail server for sign-in emails under Settings → Email

### Patch Changes

- [`34133c2`](https://github.com/bztes/vibes-kurir/commit/34133c224689013209ba9454caa54b0217438497) Thanks [@bztes](https://github.com/bztes)! - New Kurir logo.

- [`5f3e642`](https://github.com/bztes/vibes-kurir/commit/5f3e642878f1c36cab5813b2516c95f0365132de) Thanks [@bztes](https://github.com/bztes)! - The app checks `ORIGIN` at startup, so sign-in links never point to a host taken from the request

## 0.6.0

### Minor Changes

- [`88644f9`](https://github.com/bztes/vibes-kurir/commit/88644f95739f22b0f897882ae498b18dfd3593f3) Thanks [@bztes](https://github.com/bztes)! - Safer sign-in that returns you to the page you opened, and sessions no longer end after 30 days of use

- [`f4464b5`](https://github.com/bztes/vibes-kurir/commit/f4464b58444e043f693b987b7374bbc93aa43126) Thanks [@bztes](https://github.com/bztes)! - Sign in with a passkey

### Patch Changes

- [`37f8abe`](https://github.com/bztes/vibes-kurir/commit/37f8abea4c0f4c791974ae5935a6a80faf1b756a) Thanks [@bztes](https://github.com/bztes)! - Dark mode and app icon in the header.

- [`c113253`](https://github.com/bztes/vibes-kurir/commit/c1132537f3ce737dccbbce7fd931ebd4c322840d) Thanks [@bztes](https://github.com/bztes)! - New vibes logo.

## 0.5.0

### Minor Changes

- [`536688e`](https://github.com/bztes/vibes-kurir/commit/536688e16d8f456c2079bc5b569675f345d4de38) Thanks [@bztes](https://github.com/bztes)! - Full-text search in dovecot.

- [`f68cd9d`](https://github.com/bztes/vibes-kurir/commit/f68cd9d2cd0f061e78a11ad19938dec86aeaf517) Thanks [@bztes](https://github.com/bztes)! - Mail filters: users manage their own Sieve rules over ManageSieve (port 4190).

### Patch Changes

- [`38a9f83`](https://github.com/bztes/vibes-kurir/commit/38a9f83fcf518ffc881935fffe5bdd3901a38762) Thanks [@bztes](https://github.com/bztes)! - New app icon, with an Apple touch icon and 192/512 px PNG variants.

## 0.4.0

### Minor Changes

- [`4563b01`](https://github.com/bztes/vibes-kurir/commit/4563b018859f433f7750f41b767e7d5b0bc62b67) Thanks [@bztes](https://github.com/bztes)! - Rename the Docker volumes to `kurir_*`. Existing installs must copy their old volumes before upgrading, see "Upgrading from Mailcore" in the README.

## 0.3.0

### Minor Changes

- [`b2cfcf7`](https://github.com/bztes/vibes-kurir/commit/b2cfcf72befc72c38fc58d518aa18f78c7f3ec64) Thanks [@bztes](https://github.com/bztes)! - Rename to Kurir

## 0.2.0

### Minor Changes

- [`c1885be`](https://github.com/bztes/vibes-mailcore/commit/c1885bef000bf786af1f580ad9bca4e3ea9a9ad4) Thanks [@bztes](https://github.com/bztes)! - Two-factor authentication with authenticator apps

## 0.1.0

### Minor Changes

- [`bb44223`](https://github.com/bztes/vibes-mailcore/commit/bb44223cae322326ca7477864a4a97a87535e2db) Thanks [@bztes](https://github.com/bztes)! - Add a Docker health check

- [`7ba5ff0`](https://github.com/bztes/vibes-mailcore/commit/7ba5ff05107d33f6dc43a6dd16346ed1c9318433) Thanks [@bztes](https://github.com/bztes)! - Initial release: self-hosted mail server (postfix, dovecot, rspamd with its own unbound resolver) with a web UI to manage domains, mailboxes and aliases
