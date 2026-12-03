# Deploying the demo server

This guide covers the **Survey-app demo server** on AWS: what runs on it, how to put the latest code on it, and how to fix common problems. You don't need to be a developer. Copy the commands exactly, replacing anything in `<ANGLE_BRACKETS>`.

**Contents**
1. [What runs where](#1-what-runs-where)
2. [Before you start (your laptop)](#2-before-you-start-your-laptop)
3. [Redeploy the latest code (2 commands)](#3-redeploy-the-latest-code-2-commands)
4. [Set or rotate the Gemini key](#4-set-or-rotate-the-gemini-key)
5. [Reset the demo data](#5-reset-the-demo-data)
6. [Logs and status](#6-logs-and-status)
7. [Get a fixed IP (Elastic IP)](#7-get-a-fixed-ip-elastic-ip)
8. [Mobile app: Expo Go and the APK](#8-mobile-app-expo-go-and-the-apk)
9. [HTTPS later (domain + certbot)](#9-https-later-domain--certbot)
10. [Troubleshooting](#10-troubleshooting)
11. [First-time setup (reference)](#11-first-time-setup-reference)
12. [Short summary (Hinglish)](#12-short-summary-hinglish)

---

## 1. What runs where

| Item | Value |
|---|---|
| Server | AWS EC2, Ubuntu 24.04, `t3.medium` |
| Public IP | `3.110.196.140` today. **It is not fixed**: it changes every time the instance is stopped and started (see [section 7](#7-get-a-fixed-ip-elastic-ip)). |
| SSH | user `ubuntu`, key `~/.ssh/nabad-demo` |
| Firewall (security group) | `sg-0733642bb47599d8d`, shared with another instance. Open ports: **22** (SSH) and **80** (web). |
| Code | `/opt/survey-app` (git checkout of branch `dev`) |
| Backend | systemd service `survey-api` running uvicorn on `127.0.0.1:8000` (2 workers) |
| Backend config | `/opt/survey-app/backend/.env` (secrets, never in git) |
| Database | SQLite file `/opt/survey-app/backend/survey.db` |
| Web admin | static files in `/var/www/survey`, built with `VITE_API_URL=/api` |
| nginx | site `/etc/nginx/sites-available/survey`. It serves the web app on port 80 and forwards `/api`, `/docs` and `/openapi.json` to the backend. |
| HTTPS | none yet ([section 9](#9-https-later-domain--certbot)) |
| Mobile | Expo Go, currently served from a laptop. It can move to the server ([section 8](#8-mobile-app-expo-go-and-the-apk)). |

```
                       Internet
                          |
     +--------------------+-------------------------+
     |                    |                         |
 Browser             Phone (Expo Go / APK)     Phone (Expo Go)
 http://<IP>/        http://<IP>/api           exp://<IP>:8081  (only if Expo runs on the server)
     |                    |                         |
=====|====================|=========================|=====  AWS security group: 22, 80 (+8081 optional)
     v                    v                         v
 +---------------------------------------+   +--------------------------+
 | nginx :80                             |   | survey-expo (optional)   |
 |   /              -> /var/www/survey   |   | Expo/Metro :8081         |
 |   /api, /docs,                        |   | /opt/survey-app/mobile   |
 |   /openapi.json  -> 127.0.0.1:8000 ---+-+ +--------------------------+
 +---------------------------------------+ |
                                           v
                     +------------------------------------------+
                     | survey-api (uvicorn, 2 workers) :8000    |
                     | /opt/survey-app/backend  + .env          |
                     |   survey.db (SQLite)                     |
                     |   --> Google Gemini (AI mode, Analysis,  |
                     |       Hindi translation)                 |
                     +------------------------------------------+
```

The Gemini key lives **only** in `backend/.env` on the server. The web app and the phone never see it.

## 2. Before you start (your laptop)

You need:
- The SSH key file `nabad-demo` saved as `~/.ssh/nabad-demo`. On Windows that is `C:\Users\<you>\.ssh\nabad-demo`. Ask the team for it, and never commit it or share it in chat.
- A terminal. On Windows, use **Git Bash** or **PowerShell** (both include `ssh` and `scp`). On a Mac, use **Terminal**.
- This repo cloned on your laptop (to have `deploy/redeploy.sh`), or just that one file downloaded from GitHub.

On Mac or Linux, lock down the key once: `chmod 600 ~/.ssh/nabad-demo`.

Check that you can log in (type `yes` the first time):

```bash
ssh -i ~/.ssh/nabad-demo ubuntu@3.110.196.140
exit
```

If this hangs, the IP has probably changed. Look it up in the AWS console: **EC2** -> **Instances** -> click the server -> **Public IPv4 address**.

## 3. Redeploy the latest code (2 commands)

What gets deployed is whatever is on the `dev` branch on GitHub. So merge the PRs into `dev` first, including the English/Hindi PRs.

Run these from the **repo folder on your laptop** (replace the IP if it changed):

```bash
scp -i ~/.ssh/nabad-demo deploy/redeploy.sh ubuntu@3.110.196.140:/tmp/redeploy.sh
ssh -i ~/.ssh/nabad-demo ubuntu@3.110.196.140 'bash /tmp/redeploy.sh'
```

It takes 2 to 5 minutes. It ends with something like:

```
==> Health check
API (direct):    {"status":"ok"}
API (via nginx): {"status":"ok"}
Web page:        HTTP 200
==> Done. Deployed 1a2b3c4
```

Then open `http://3.110.196.140/` in the browser and press `Ctrl+Shift+R` to skip the browser cache.

**What the script does.** It pulls `dev`, backs up the database to `backend/backups/` (keeping the last 5), installs Python packages, restarts the API, rebuilds the web app and copies it to `/var/www/survey`, reloads nginx, restarts `survey-expo` if it is installed, and checks that everything answers. It **keeps** `backend/.env` and all data. You can run it as many times as you like.

**New database tables** (like the Hindi translation table) are created automatically when the API starts. There is no migration step.

Once the code is on the server, you can also run it there directly: `bash /opt/survey-app/deploy/redeploy.sh`.

### English/Hindi: pre-warm Hindi (optional, recommended before a demo)

The first time someone opens a survey in Hindi, the server asks Gemini to translate it, which takes a few seconds. After that the translation is saved. To do it ahead of time (this needs the Gemini key, [section 4](#4-set-or-rotate-the-gemini-key)):

```bash
ssh -i ~/.ssh/nabad-demo ubuntu@3.110.196.140 'bash /opt/survey-app/deploy/warm-hindi.sh http://127.0.0.1'
```

Or deploy and pre-warm in one go: `ssh ... 'bash /tmp/redeploy.sh --warm-hindi'`.

The script logs in as the admin (username and password from `backend/.env`) and translates the latest published version of every survey. **Run it again after publishing a new survey version**, because each version is translated separately. If the admin password was changed in the web app, pass it in: `ADMIN_PASSWORD='<new password>' bash /opt/survey-app/deploy/warm-hindi.sh http://127.0.0.1`.

## 4. Set or rotate the Gemini key

AI mode, AI Analysis and Hindi all need a Gemini key. Create one at <https://aistudio.google.com/apikey>.

```bash
ssh -i ~/.ssh/nabad-demo ubuntu@3.110.196.140
```

Then on the server, paste these lines. The key is read without showing on screen and isn't saved in the shell history.

```bash
read -rsp "Paste the Gemini key and press Enter: " K; echo
ENV=/opt/survey-app/backend/.env
grep -q '^GEMINI_API_KEY=' "$ENV" && sed -i "s|^GEMINI_API_KEY=.*|GEMINI_API_KEY=$K|" "$ENV" || echo "GEMINI_API_KEY=$K" >> "$ENV"
unset K
sudo systemctl restart survey-api
```

Check that the key works (it makes one tiny Gemini request):

```bash
cd /opt/survey-app/backend && .venv/bin/python -c "from app.config import Settings; from app.services.gemini import GeminiClient as G; s=Settings(); print(G(s.gemini_api_key, s.gemini_model).analyze(prompt='Return {\"ok\": true}', schema={'type':'object','properties':{'ok':{'type':'boolean'}}}))"
```

`{'ok': True}` means it works. An error shows the real reason (see [Troubleshooting](#10-troubleshooting)).

- **Rotate** (replace) a key: run the same steps with the new key, then delete the old key in Google AI Studio.
- **Change the model**: edit `GEMINI_MODEL=` in the same file (`nano /opt/survey-app/backend/.env`, then `Ctrl+O`, `Enter`, `Ctrl+X`), then `sudo systemctl restart survey-api`.
- After **any** edit to `backend/.env`, run `sudo systemctl restart survey-api`.

## 5. Reset the demo data

This wipes all responses and surveys and goes back to the seed: the admin, 3 surveyors, survey `SRV-NAB1` and about 50 demo responses. The old database is kept as a backup file.

```bash
ssh -i ~/.ssh/nabad-demo ubuntu@3.110.196.140
sudo systemctl stop survey-api
cd /opt/survey-app/backend
mkdir -p backups && mv survey.db "backups/survey-before-reset-$(date +%Y%m%d-%H%M).db"
.venv/bin/python -m app.seed --demo
sudo systemctl start survey-api
curl -s http://127.0.0.1/api/health
```

Logins after a reset are in the [README](../README.md#demo-logins-from-the-seed) (`admin@survey.app` / the `ADMIN_PASSWORD` in `.env`). The Hindi translations are cleared as well, so run `warm-hindi.sh` again.

To **undo** a reset, stop the API, copy a file from `backend/backups/` back to `backend/survey.db`, and start the API again.

## 6. Logs and status

```bash
sudo systemctl status survey-api --no-pager       # is the API running?
sudo journalctl -u survey-api -n 100 --no-pager   # last 100 lines of API logs
sudo journalctl -u survey-api -f                  # live logs (Ctrl+C to stop)
sudo tail -n 50 /var/log/nginx/error.log          # nginx errors (502, 504, ...)
sudo tail -f /var/log/nginx/access.log            # every request, live
sudo journalctl -u survey-expo -f                 # Expo, if it runs on the server
cd /opt/survey-app && git log --oneline -3        # which code version is deployed
free -m; df -h /                                  # memory and disk
```

Restart things: `sudo systemctl restart survey-api`, `sudo systemctl reload nginx`. Reboot the whole server: `sudo reboot` (the IP stays the same on a reboot. It changes only on **stop** then **start**).

## 7. Get a fixed IP (Elastic IP)

**Why.** Today the IP changes whenever the instance is stopped and started. Several things contain the IP: the Expo Go link (`exp://<IP>:8081`), the API address built into the mobile app and the APK (`http://<IP>/api`), `CORS_ORIGINS`, and any links you've already shared. When the IP changes, all of them break, and the APK has to be rebuilt. An **Elastic IP** is a fixed address that stays with the server.

**Cost.** AWS charges for every public IPv4 address (about USD 0.005/hour, roughly USD 3.6/month), whether it's an Elastic IP or not. So attaching one costs about the same as now. An Elastic IP that is **not** attached to a running server is still charged, so release it if you delete the server.

### Steps in the AWS console

1. Sign in to the AWS console and select the server's **region** (top-right).
2. Open **EC2** -> left menu **Network & Security** -> **Elastic IPs**.
3. Click **Allocate Elastic IP address** -> leave **Amazon's pool of IPv4 addresses** selected -> click **Allocate**.
4. Select the new address in the list -> **Actions** -> **Associate Elastic IP address**.
5. **Resource type**: `Instance`. **Instance**: choose the survey server. **Private IP address**: pick the one shown. Click **Associate**.
6. The server's public IP is now the Elastic IP (the old IP stops working immediately). Optional: in the Elastic IPs list, click the name cell and name it `survey-demo`.

### Then update everything that has the old IP

Replace `<NEW_IP>` with the Elastic IP.

1. **SSH**: use `ubuntu@<NEW_IP>` from now on.
2. **Backend CORS**: on the server, run `nano /opt/survey-app/backend/.env` and set `CORS_ORIGINS=http://<NEW_IP>`. Then `sudo systemctl restart survey-api`. (The web app calls `/api` on the same address, so CORS rarely matters for it. Keep this value in step anyway.)
3. **nginx**: if `/etc/nginx/sites-available/survey` has the old IP in `server_name`, change it (or use `server_name _;`), then `sudo nginx -t && sudo systemctl reload nginx`.
4. **Expo on the server**: redo the `sed ... | sudo tee ...` step in [deploy/expo-on-server.md](../deploy/expo-on-server.md#step-4-run-it-as-a-service-keeps-running-after-you-log-out-and-after-reboots) with the new IP, then restart `survey-expo`.
5. **Expo on a laptop**: set `EXPO_PUBLIC_API_URL=http://<NEW_IP>/api` in `mobile/.env`, then `npx expo start --lan --clear`.
6. **APK**: rebuild it with `EXPO_PUBLIC_API_URL=http://<NEW_IP>/api` and share the new APK. The old APK keeps calling the old IP.
7. Update any shared links or bookmarks.

## 8. Mobile app: Expo Go and the APK

- **Expo Go served from the server** (no laptop needed): follow [deploy/expo-on-server.md](../deploy/expo-on-server.md). It opens TCP port 8081 (with exact AWS console clicks), installs the [survey-expo.service](../deploy/survey-expo.service) unit, and covers the `--tunnel` alternative.
- **Expo Go served from a laptop**: set `EXPO_PUBLIC_API_URL=http://<SERVER_IP>/api` in `mobile/.env`, then `npx expo start --lan --clear`. The phone must be on the same Wi-Fi as the laptop, but the API is on the server.
- **APK**: `EXPO_PUBLIC_API_URL` is baked in when the APK is built. Any change to the IP or domain means a new APK.

The English/Hindi picker in the app needs the new backend on the server **and** the new mobile code. Redeploy the server, restart Expo (or rebuild the APK), and reload the app in Expo Go.

## 9. HTTPS later (domain + certbot)

Get an Elastic IP first ([section 7](#7-get-a-fixed-ip-elastic-ip)). Free HTTPS certificates need a **domain name**, not a bare IP.

1. **Domain**: at the domain provider, add an **A record**, for example `survey.example.com` -> `<ELASTIC_IP>`. Wait until `ping survey.example.com` shows that IP.
2. **Open port 443**: in the AWS console, add an inbound rule `HTTPS`, port 443, source `0.0.0.0/0`. The steps are the same as for port 8081 in [deploy/expo-on-server.md](../deploy/expo-on-server.md#step-1-open-port-8081-in-aws). Prefer a separate security group, because `sg-0733642bb47599d8d` is shared.
3. **nginx server_name**: on the server, run `sudo nano /etc/nginx/sites-available/survey` and set `server_name survey.example.com;`. Then `sudo nginx -t && sudo systemctl reload nginx`.
4. **Certificate**:
   ```bash
   sudo apt-get update && sudo apt-get install -y certbot python3-certbot-nginx
   sudo certbot --nginx -d survey.example.com     # enter an email, agree, choose "redirect"
   sudo certbot renew --dry-run                   # checks auto-renewal
   ```
   certbot edits the nginx site for you, adding port 443 and an http -> https redirect.
5. **Backend**: set `CORS_ORIGINS=https://survey.example.com` in `backend/.env`, then `sudo systemctl restart survey-api`.
6. **Web**: no change needed. It uses `/api` on whatever address it was opened from.
7. **Mobile**: set `EXPO_PUBLIC_API_URL=https://survey.example.com/api` (in `survey-expo.service`, the laptop's `mobile/.env`, and the APK build), then restart Expo or rebuild the APK.

## 10. Troubleshooting

| Symptom | Cause and fix |
|---|---|
| The site doesn't load at all, or `ssh` hangs | The IP probably changed (stop and start). Check **EC2** -> **Instances** -> **Public IPv4 address**. Also check that the instance is **Running**. |
| **Brave**, or sometimes Chrome, spins and then "This site can't be reached" / times out | The browser auto-upgrades `http://` to `https://`, and port 443 isn't open, so it waits forever. Type the full `http://3.110.196.140/`. In **Brave**, click the lion icon (Shields) -> turn **Shields off for this site**, or go to **Settings** -> **Shields** -> "Upgrade connections to HTTPS" and add an exception. Or use another browser. The real fix is HTTPS ([section 9](#9-https-later-domain--certbot)). |
| Web shows "AI service unavailable", or AI mode fails | Run the key check in [section 4](#4-set-or-rotate-the-gemini-key) to see the real Gemini error, and see the next three rows. An empty `GEMINI_API_KEY` gives "not configured". |
| Gemini `429 RESOURCE_EXHAUSTED` | Free-tier quota is used up (about 20 requests/day per model; each spoken answer is 1 request, each Hindi translation is 1). Wait for the daily reset, switch `GEMINI_MODEL`, or enable billing on the Google project. |
| Gemini `404 ... not found / no longer available to new users` | The key can't use that model. Set `GEMINI_MODEL` to a current model (default `gemini-3.5-flash-lite`), then restart `survey-api`. |
| Gemini `503 UNAVAILABLE` | Google's model is overloaded. Retry in a minute or switch `GEMINI_MODEL`. |
| Hindi shows English text instead | Hindi translation failed (usually the quota or a missing key) and the app fell back to English. Fix the key or quota, then run `warm-hindi.sh`. |
| Browser console shows a **CORS** error | The page was opened from an address that isn't in `CORS_ORIGINS`. Add it, comma-separated (for example `CORS_ORIGINS=http://3.110.196.140,https://survey.example.com`), then restart `survey-api`. Opening the site at `http://<IP>/` normally needs no CORS. |
| `502 Bad Gateway` from nginx | The API is down. Run `sudo systemctl status survey-api` and `sudo journalctl -u survey-api -n 100`. A common cause is a typo in `.env`. Fix it and restart. |
| Old version still showing after a redeploy | Hard-refresh with `Ctrl+Shift+R`. Check `git log --oneline -1` on the server against GitHub `dev`. |
| `redeploy.sh` stops at "git pull failed" | Someone edited files on the server. Run `cd /opt/survey-app && git status` to see them. To discard them, run `git reset --hard origin/dev`, then rerun the script. (`.env` and `survey.db` aren't in git, so they're safe.) |
| `npm ci` / build killed, or "JavaScript heap out of memory" | Not enough memory. Add 2 GB swap (commands in [deploy/expo-on-server.md](../deploy/expo-on-server.md#step-2-prepare-the-server-once)). |
| **Phone can't connect** (login spins, "Network request failed") | (1) In the phone's browser, open `http://<IP>/api/health`. It should show `{"status":"ok"}`. If it doesn't, the IP is wrong or the server is down. (2) Check that the app's `EXPO_PUBLIC_API_URL` is `http://<current IP>/api` (Expo caches it, so restart with `--clear`). (3) For Expo Go from the server, port 8081 must be open. (4) Office or guest Wi-Fi sometimes blocks odd ports. Try mobile data, or `--tunnel`. |

## 11. First-time setup (reference)

The server is already set up. This section records how, so it can be rebuilt. Run it as `ubuntu` on a fresh Ubuntu 24.04 instance with ports 22 and 80 open.

```bash
# Packages
sudo apt-get update
sudo apt-get install -y git nginx python3 python3-venv python3-pip curl rsync
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs                      # Node 22 (the web build needs >= 22.12)

# Code
sudo mkdir -p /opt/survey-app && sudo chown ubuntu:ubuntu /opt/survey-app
git clone --branch dev https://github.com/deepreef-ai/Survey-app.git /opt/survey-app

# Backend
cd /opt/survey-app/backend
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp .env.example .env
nano .env    # set JWT_SECRET (any long random string: python3 -c 'import secrets;print(secrets.token_hex(32))'),
             # ADMIN_PASSWORD, GEMINI_API_KEY, CORS_ORIGINS=http://<IP>
.venv/bin/python -m app.seed --demo
```

`/etc/systemd/system/survey-api.service`:

```ini
[Unit]
Description=Survey-app API
After=network.target

[Service]
User=ubuntu
WorkingDirectory=/opt/survey-app/backend
ExecStart=/opt/survey-app/backend/.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 2
Restart=always

[Install]
WantedBy=multi-user.target
```

`/etc/nginx/sites-available/survey`:

```nginx
server {
    listen 80 default_server;
    server_name _;

    root /var/www/survey;
    index index.html;
    client_max_body_size 20m;            # audio uploads for AI mode

    location ~ ^/(api|docs|openapi.json) {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 180s;         # Gemini calls (AI Analysis, Hindi) can be slow
    }

    location / {
        try_files $uri $uri/ /index.html;   # single-page app routing
    }
}
```

```bash
sudo ln -sf /etc/nginx/sites-available/survey /etc/nginx/sites-enabled/survey
sudo rm -f /etc/nginx/sites-enabled/default
sudo systemctl daemon-reload && sudo systemctl enable --now survey-api
bash /opt/survey-app/deploy/redeploy.sh     # builds the web app, copies it, reloads nginx, health check
```

The nginx block above is a reference. The live file on the server may differ slightly. If Hindi pre-warm or AI Analysis times out through nginx (504), raise `proxy_read_timeout` in the live file.

## 12. Short summary (Hinglish)

> **Udit ke liye: short mein**
>
> - **Naya code server pe daalna**: laptop pe repo folder mein ye 2 commands chalao (IP badla ho to naya IP daalo):
>   ```
>   scp -i ~/.ssh/nabad-demo deploy/redeploy.sh ubuntu@3.110.196.140:/tmp/redeploy.sh
>   ssh -i ~/.ssh/nabad-demo ubuntu@3.110.196.140 'bash /tmp/redeploy.sh'
>   ```
>   End mein `{"status":"ok"}` dikhe to sab theek hai. Data (`survey.db`) aur `.env` safe rehte hain, aur DB ka backup bhi ban jaata hai.
> - **Hindi demo se pehle**: `ssh ... 'bash /opt/survey-app/deploy/warm-hindi.sh http://127.0.0.1'`. Isse Hindi translation pehle se ready ho jaata hai. Har naye published version ke baad dobara chalao.
> - **Gemini key**: section 4 follow karo, phir `sudo systemctl restart survey-api`. Key ke bina AI mode, AI Analysis aur Hindi nahi chalenge.
> - **IP fixed nahi hai**: server stop/start karne par IP badal jaata hai, aur phir Expo link, APK aur CORS sab toot jaate hain. Isliye **Elastic IP** le lo (section 7). Kharcha lagbhag same hai.
> - **Brave browser** mein site na khule to `http://` poora type karo ya Shields off karo. Brave khud `https` pe le jaata hai, jo abhi band hai.
> - **Kuch toota?** `sudo journalctl -u survey-api -n 100` se logs dekho, ya section 10 (Troubleshooting) dekho.
> - **Main branch mein merge sirf Udit ki permission se.** Deploy hamesha `dev` branch se hota hai.
