# Cloud computer deployment

Run the build commands from the repository root. The node needs Docker on Linux amd64 and the existing website network `codey-website_codey`. For a 4-vCPU, 7.7-GiB host, set node capacity to **3** with **2 GiB and 1.5 CPUs** per computer. Check `docker system df` first. On the reference host `docker builder prune` could recover about 4.9 GB of unused build cache.

1. Build and publish the desktop image on a build machine with registry access. The image pins Webtop Ubuntu XFCE `c069b8aa-ls16` and CUA Driver `0.83.0`.

   ```sh
   docker buildx build --platform linux/amd64 -t codeguys/cloud-computer:latest --push deploy/cloud-computer
   ```

2. On the node, keep `cloudagent/` and `deploy/` together as in this checkout. Create the tenant network once and pull the desktop image before provisioning.

   ```sh
   docker network create codey-cloud
   docker pull codeguys/cloud-computer:latest
   cd deploy/cloud-agent
   cp .env.example .env
   chmod 600 .env
   ```

3. Set `CLOUD_NODE_SECRET` in `.env` to the output of `openssl rand -hex 32`. Keep the same secret across restarts. `CLOUD_COMPUTER_IMAGE` fixes the image repository the agent may run; a plan's `spec.image` (镜像版本) can only select another tag of that same repository, so pull every tag you intend to offer. New volumes record the resolved local image ID and resets rebuild from it, so keep those images on the node. Run `docker compose up -d --build` here. Only the agent mounts the Docker socket. Keep port 3140 on loopback.

4. Set `CLOUD_NODE_URL=http://cloud-agent:3140` and the same `CLOUD_NODE_SECRET` in the **website** environment. Recreate the website service. Optionally bind its published port to `127.0.0.1:3131` to prevent direct public access.

5. Merge `deploy/caddy/cloud-desktop.caddy` into the existing HTTPS site in `/data/caddy/Caddyfile`. Preserve the full desktop path and exclude ticket query strings from access logs. With the usual container mount, run `docker exec caddy caddy validate --config /etc/caddy/Caddyfile` and then `docker exec caddy caddy reload --config /etc/caddy/Caddyfile`. Adjust the in-container path if needed.

Confirm the node heartbeat and open a desktop through the website. An unauthenticated request to `/cloud-desktop/1/` should return 401. Tickets expire after 60 seconds and the replay cache resets when the agent restarts. The signed browser cookie lasts 12 hours.
