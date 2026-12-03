# Run Expo (for Expo Go) on the demo server

Today the mobile app is served by Expo running on someone's laptop. When the laptop sleeps or changes Wi-Fi, phones lose the app. This guide moves Expo onto the EC2 server so any phone, on any network, can open the app in **Expo Go**.

> Expo Go is for demos and testing. A real install is an APK (Android build). Both need the server IP, so read the Elastic IP section in [docs/DEPLOYMENT.md](../docs/DEPLOYMENT.md#7-get-a-fixed-ip-elastic-ip) first.

## How it works

```
Phone (Expo Go)
  |  exp://<SERVER_IP>:8081   -> Expo/Metro on the server sends the app's JavaScript bundle
  |  http://<SERVER_IP>/api   -> nginx (port 80) -> backend on 127.0.0.1:8000
  v
EC2 server
```

Two settings make this work:

| Setting | Value | Why |
|---|---|---|
| `REACT_NATIVE_PACKAGER_HOSTNAME` | `<SERVER_IP>` | Expo tells the phone to download the bundle from this address. Without it, Expo gives the server's private IP (172.31.x.x), which phones can't reach. |
| `EXPO_PUBLIC_API_URL` | `http://<SERVER_IP>/api` | The API address built into the app. It goes through nginx on port 80, so port 8000 stays closed. |
| `CI=1` | | Runs Expo without keyboard prompts, which a background service needs. |

Replace `<SERVER_IP>` with the server's **current** public IP everywhere (today `3.110.196.140`). It changes whenever the instance is stopped and started, unless you attach an Elastic IP.

## Step 1. Open port 8081 in AWS

Phones fetch the bundle on TCP port 8081. The security group `sg-0733642bb47599d8d` is **shared with another instance**, so a rule added there opens 8081 on that instance too. The cleaner way is a small extra security group used only by this server.

### Option A (recommended): a separate security group for 8081

1. Sign in to the AWS console and pick the **same region** as the server (top-right menu). If **EC2** -> **Instances** doesn't list the server, you're in the wrong region.
2. Open **EC2** -> left menu **Network & Security** -> **Security Groups** -> **Create security group**.
3. Fill in:
   - **Security group name**: `survey-expo-8081`
   - **Description**: `Expo Go dev server for Survey-app`
   - **VPC**: the same VPC as the server (check the server's **Networking** tab if unsure).
4. Under **Inbound rules** click **Add rule**:
   - **Type**: `Custom TCP`
   - **Port range**: `8081`
   - **Source**: `Anywhere-IPv4` (`0.0.0.0/0`), or `My IP` if only you will test.
   - **Description**: `Expo Go`
5. Leave the outbound rules as they are. Click **Create security group**.
6. Go to **Instances**, tick the survey server, then **Actions** -> **Security** -> **Change security groups**.
7. In the search box pick `survey-expo-8081`, click **Add security group**, then **Save**. The old group stays attached, so ports 22 and 80 still work.

### Option B: add the rule to the shared group

**EC2** -> **Security Groups** -> `sg-0733642bb47599d8d` -> **Inbound rules** tab -> **Edit inbound rules** -> **Add rule** -> `Custom TCP`, port `8081`, source `0.0.0.0/0` -> **Save rules**. Remember that the other instance in this group is now open on 8081 too.

To close the port later, delete the rule (or remove `survey-expo-8081` from the instance with **Change security groups**).

## Step 2. Prepare the server (once)

SSH in (`ssh -i ~/.ssh/nabad-demo ubuntu@<SERVER_IP>`), then:

```bash
# Metro needs memory while bundling. Add 2 GB swap if there is none.
free -m | grep -i swap
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# Install the mobile app's packages
cd /opt/survey-app/mobile
npm ci --no-audit --no-fund

# Check where npx is (the service file assumes /usr/bin/npx)
which npx
```

If `which npx` prints something else (for example `/home/ubuntu/.nvm/...`), use that path in `ExecStart=` below.

## Step 3. Quick manual test

```bash
cd /opt/survey-app/mobile
CI=1 REACT_NATIVE_PACKAGER_HOSTNAME=<SERVER_IP> EXPO_PUBLIC_API_URL=http://<SERVER_IP>/api \
  npx expo start --lan --port 8081
```

Wait for `Waiting on exp://<SERVER_IP>:8081`. On the phone, open **Expo Go** -> **Enter URL manually** -> `exp://<SERVER_IP>:8081`. The first load takes 1 to 2 minutes while the bundle builds. Press `Ctrl+C` when done.

## Step 4. Run it as a service (keeps running after you log out and after reboots)

The unit file is [survey-expo.service](survey-expo.service). Put the current IP in it and install it:

```bash
cd /opt/survey-app
IP=<SERVER_IP>
sed "s/3\.110\.196\.140/$IP/g" deploy/survey-expo.service | sudo tee /etc/systemd/system/survey-expo.service >/dev/null
sudo systemctl daemon-reload
sudo systemctl enable --now survey-expo
sudo systemctl status survey-expo --no-pager
journalctl -u survey-expo -f          # watch the log; Ctrl+C to stop watching
```

From now on `deploy/redeploy.sh` notices this service and restarts it after each deploy, so phones get the new code. In Expo Go, shake the phone and tap **Reload** to pick it up.

**When the IP changes**, run the `sed ... | sudo tee ...` line again with the new IP, then `sudo systemctl daemon-reload && sudo systemctl restart survey-expo`.

To stop it: `sudo systemctl disable --now survey-expo`.

## Alternative: `--tunnel` (no port 8081, works behind strict networks)

Expo can route the bundle through an ngrok tunnel. You don't need the security group rule or `REACT_NATIVE_PACKAGER_HOSTNAME`. The catches: it's slower, the URL (`exp://xxxx.exp.direct`) changes every time Expo restarts, and it depends on a free third-party service that sometimes fails.

```bash
sudo npm install -g @expo/ngrok@^4.1.0     # global, so package.json on the server stays clean
cd /opt/survey-app/mobile
CI=1 EXPO_PUBLIC_API_URL=http://<SERVER_IP>/api npx expo start --tunnel --port 8081
```

Copy the `exp://...exp.direct` URL from the output into Expo Go. The API still goes through `http://<SERVER_IP>/api`, so port 80 must be open (it already is). To run the tunnel as the service, change `ExecStart` to `... expo start --tunnel --port 8081`, then read the URL from `journalctl -u survey-expo`.

## Troubleshooting

| Symptom | Fix |
|---|---|
| Expo Go spins, then "Could not connect to development server" | Port 8081 is not open (Step 1), or `REACT_NATIVE_PACKAGER_HOSTNAME` is an old IP. Test from a laptop: `curl http://<SERVER_IP>:8081/status` should print `packager-status:running`. |
| The app opens, but login spins or shows a network error | `EXPO_PUBLIC_API_URL` is wrong or uses an old IP. Test `http://<SERVER_IP>/api/health` in the phone's browser. After changing it, restart the service. Expo caches env values, so if it still uses the old one, add `--clear` to `ExecStart` once. |
| "Project is incompatible with this version of Expo Go" | Update Expo Go from the Play Store or App Store. The project uses Expo SDK 58. |
| Service keeps restarting, log shows `JavaScript heap out of memory` or the process gets killed | Add swap (Step 2). |
| Service fails with `npx: not found` (status 203/EXEC) | Fix the `ExecStart` path (`which npx`). |
