# VPS testing · public landing, private interactions

The private source repository is [mrmcgrain/ava-first-72](https://github.com/mrmcgrain/ava-first-72).
The test app is configured at [Ava First 72](https://projects.nullcorp.dev/ava-first-72/).
Use the testing username and password saved outside Git in `.local/testing-access.txt`.
The landing page, built assets and read-only health status load without a login. Voice/text session APIs, knowledge tools, admin routes and other browser API paths still require the existing HTTP Basic login. Browser microphone access works over HTTPS. The sign-in link opens a protected navigation and returns to the landing page. Existing signed provider webhooks retain their separate signature checks.

## Delivery pipeline

`.github/workflows/deploy.yml` checks pull requests and pushes to `main`. It installs the pinned lockfile on Node 22.22.3, checks syntax and Prisma, seeds a separate disposable PostgreSQL 17 catalog, runs the full automated suite, builds the browser client with `/ava-first-72/` as its base path, and audits dependencies. No OpenAI credential is needed in CI.

After checks pass on `main`, the workflow uploads the exact built artifact over SSH. A dedicated key can run only the Ava upload command. It cannot open a shell, forward ports or deploy other projects. GitHub stores `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY` and `VPS_KNOWN_HOSTS` as repository secrets. Host keys were obtained through the already authenticated administrator connection. The workflow uses read-only repository permissions and SHA-pinned official actions. See [GitHub's workflow security guidance](https://docs.github.com/en/actions/reference/security/secure-use).

The upload command validates the archive and installs production dependencies without lifecycle scripts. The VPS uses the separate PostgreSQL 211 catalog through the `pg` driver, so Prisma generation is unnecessary in the application release. Only meals is enabled; meeting rows remain staged and inaccessible to the runtime role. See [catalog operations](catalog-import.md). A root-owned activation command switches the release symlink, restarts only Ava and checks the expected commit and voice readiness. An unsuccessful startup restores the previous release. Older successful releases remain available for manual rollback. Records-only pushes skip deployment; use **Run workflow** for an explicit rebuild.

Deployment changes to `deploy/` are checked into the repository, but the privileged upload/activation scripts, service and Nginx configuration require an administrator to install them. Application deployments never replace those privileged files.

## Apply the public landing policy on the existing VPS

The restricted application deploy key cannot edit the privileged Nginx snippet.
Before merging this change, copy the reviewed `deploy/nginx-location.conf` to the VPS using administrator SSH and run the following on the VPS with root privileges from the directory containing that reviewed file (do not rerun bootstrap):

```bash
backup="/etc/nginx/snippets/ava-first-72.conf.bak.$(date +%Y%m%d%H%M%S)"
cp -a /etc/nginx/snippets/ava-first-72.conf "$backup"
install -m 644 nginx-location.conf /etc/nginx/snippets/ava-first-72.conf
if nginx -t; then
  systemctl reload nginx
else
  cp -a "$backup" /etc/nginx/snippets/ava-first-72.conf
  exit 1
fi
```

Check with an unauthenticated client: landing and health return 200, voice/text session creation returns 401, and admin and knowledge remain 401. Merge only after the gateway change is confirmed; application CI will repeat these checks. To revert the gateway policy, restore the backup, run `nginx -t` and reload.

## VPS layout

- `/srv/ava-first-72/releases/<commit>` contains immutable application builds.
- `/srv/ava-first-72/current` points to the active build.
- `ava-first-72.service` runs as the separate `ava-first-72` user on `127.0.0.1:3072`, starts at boot and restarts after a crash.
- `ava72-deploy` uploads only this app. Its sudo permission is limited to the argument-validated activation command.
- `/etc/ava-first-72/runtime.env` is root-readable and contains the reused OpenAI key and nonsecret runtime settings. It imports no receptionist database or tenant settings.
- `/etc/ava-first-72/testing.htpasswd` holds the testing password hash. [Nginx HTTP Basic authentication](https://nginx.org/en/docs/http/ngx_http_auth_basic_module.html) enforces access before requests reach Ava.
- `/etc/ava-first-72/testing-access.txt` is a root-only recovery copy of the testing login.
- `/etc/nginx/snippets/ava-first-72.conf` adds the separate HTTPS path to the existing receptionist virtual host. Existing routes and the receptionist service are retained. Nginx configuration was backed up before the include was added.

No audio, transcripts or guest plans are written to disk. The OpenAI key stays on the VPS and never enters GitHub Actions or the browser. Nginx access logging is disabled for this path. Journald records service startup and errors without request bodies.

## Operate and recover

```bash
# Administrator commands from this workstation:
ssh -F /home/null/.ssh/config vps 'systemctl status ava-first-72 --no-pager'
ssh -F /home/null/.ssh/config vps 'journalctl -u ava-first-72 -n 50 --no-pager'
ssh -F /home/null/.ssh/config vps 'readlink /srv/ava-first-72/current'

# Roll back to an existing full commit SHA:
ssh -F /home/null/.ssh/config vps '/usr/local/sbin/ava-first-72-activate <full-commit-sha>'
```

The explicit SSH config bypasses a pre-existing local system SSH include permission error. No workstation SSH configuration was changed.

For a replacement VPS, copy `deploy/` using administrator SSH and run `bootstrap.sh` as root with the path of an already authorized OpenAI env file and a dedicated deployment public key. Review paths and hostname before doing so. It creates separate Ava accounts, secret files, service and Nginx include. Keep private keys, runtime env files and testing credentials out of the repository and project-record mirrors.

## Scope

This remains a private browser test with existing session limits and unavailable routing. The live resource mode uses real downloaded 211 listings, a current timestamp and a meals-only gate; all leads need provider confirmation. The fixed November 20 clock and two synthetic records apply only when explicitly using the fixture backend. Saved plans, phone lines, SMS and user-account identity are outside this increment. Physical microphone quality and audible acceptance still need a human test on the device you will use away from home.

## Twilio Voice pilot

Deploy the checked release before configuring Twilio. The phone handler is disabled by default. It uses Twilio speech recognition and text-to-speech with Ava's existing text conversation service and Luna tools. Phone sessions use separate guest-session limits. Webhook retries do not trigger a second resource lookup.

1. Add `AVA_TWILIO_ACCOUNT_SID`, `AVA_TWILIO_AUTH_TOKEN`, `AVA_TWILIO_NUMBER` (E.164), and `AVA_TWILIO_VOICE_ENABLED=1` to a root-managed systemd environment file loaded by Ava. Keep authentication values outside Git. Use the selected Ava number, `+14804187739`, for the private pilot before publishing it to clients. The configured public origin and existing model access are required.
2. Install `deploy/nginx-twilio-voice.conf` as a separate snippet on the VPS. Include it inside the projects HTTPS server block, run `nginx -t`, reload Nginx and restart Ava. It exposes just the exact Twilio path. Requests must have a valid Twilio signature and match the configured account and destination. Verify that an unsigned POST returns 403 and that the browser voice/text endpoints still require the private sign-in.
3. On the selected Ava number, set the inbound voice webhook to POST to `https://projects.nullcorp.dev/ava-first-72/api/twilio/voice`. Use the same URL with `?status` appended for the call status callback. Test an audible greeting, a Phoenix meal lookup, follow-up, and hangup from a phone. Check Twilio's call record for errors.
4. Share the number with clients after the private pilot passes. The separate Acme Plumbing number stays on its existing SIP trunk.

Automatic SMS is a separate pending integration. Until the A2P campaign is approved and the consent, send and status callbacks are implemented, use the existing manual copy flow.

## Native GPT-Live SIP pilot

This path is independent of the existing Twilio Voice webhook. The 480 line stays on its existing route until the separate SIP pilot passes. The signed OpenAI webhook starts GPT-Live 1.1 with marin and attaches a server-side WebSocket for Luna. SIP carries both directions of call audio; the sideband does not relay audio or persist transcripts.

1. In the OpenAI project that owns Ava's API key, verify Live SIP inbound access and create a webhook for `live.transport.incoming`. The endpoint is `https://projects.nullcorp.dev/ava-first-72/api/openai/live-sip`. Store the generated signing secret as `AVA_OPENAI_LIVE_SIP_WEBHOOK_SECRET` in a root-managed Ava environment file. The endpoint is disabled without that value.
2. On the VPS, include `deploy/nginx-openai-live-sip.conf` inside the projects HTTPS server block. Check Nginx syntax, restart Ava, and confirm that an unsigned POST to the exact path returns 403 and the browser voice/text endpoints still require access. The gateway continues to protect browser interactions and administration.
3. Use a dedicated secure Twilio test trunk and an authorized test line. Enable Secure Trunking for TLS/SRTP. Set the origination URI to `sip:<OPENAI_PROJECT_ID>@sip.api.openai.com;transport=tls`, substituting the ID of the project with the webhook. Keep the current 480 number and the Acme trunk in place during testing.
4. Call the test line. Confirm the opening uses marin and identifies Ava. Interrupt a longer response and verify Ava stops and responds to the correction. Ask about André House meals in Phoenix, confirm a sourced call-first result and a spoken follow-up, then hang up. Confirm the call and Luna execution in the provider traces. Review test results before associating the 480 number with the pilot trunk. Keep its prior voice webhook and status callback for rollback.

References: [GPT-Live SIP](https://developers.openai.com/api/docs/guides/voice-sip?voice-api=live), [OpenAI server-side controls](https://developers.openai.com/api/docs/guides/voice-server-controls), and [Twilio Elastic SIP Trunking](https://www.twilio.com/docs/sip-trunking).
