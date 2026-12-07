# Deploying Skyward

```
 Browser ──HTTPS──▶ Vercel (Next.js site + /api/chat Gemini agent)
                       │  /backend/* proxied server-side
                       ▼
                 AWS EC2 (Docker Compose)
                   ├─ Spring Boot API :8081 (JWT login) ──▶ SerpAPI (Google Flights)
                   └─ Postgres 17
 GitHub push to main ─▶ GitHub Actions: build image → GHCR → SSH deploy to EC2
```

The browser only ever talks to the Vercel site. Vercel forwards `/backend/*` to EC2 over plain HTTP from its own servers, so you don't need a domain or an HTTPS certificate on EC2 to start.

## Current deployment

| Piece | Where |
| --- | --- |
| Site | https://skyward-travel-planner.vercel.app (Vercel project `skyward-travel-planner`, root `smart-travel-planner/frontend`) |
| API server | EC2 `skyward`, t3.micro Ubuntu 24.04, **us-east-2 (Ohio)**, Elastic IP `18.119.148.249`, AWS account "Fresh Deploy" (free plan credits) |
| SSH | `ssh -i ~/.ssh/skyward_ec2 ubuntu@18.119.148.249` (key created locally and imported to EC2 as `skyward`) |
| Server secrets | `~/skyward/.env` on the server (DB password, JWT secret, SerpAPI key) |
| Vercel env | `GEMINI_API_KEY` (secret), `BACKEND_URL=http://18.119.148.249:8081` |
| GitHub Actions | variable `EC2_HOST`, secret `EC2_SSH_KEY` |

The steps below are how to set this up from scratch.

## What you need

| Account | Cost | Used for |
| --- | --- | --- |
| [AWS](https://aws.amazon.com/free) | Free plan credits for ~6 months, then ~$10–12/month | EC2 server for the API + database |
| [Vercel](https://vercel.com/signup) (sign up with GitHub) | Free (Hobby) | Frontend + chat |
| [Google AI Studio](https://aistudio.google.com) | Free tier | The chat assistant (Gemini) |
| SerpAPI | You already have a key | Flight data |

---

## 1. AWS: launch the server (about 20 minutes)

1. Create an AWS account and sign in to the console. Pick the **Free plan**.
2. **Set a budget alarm first:** Billing → Budgets → Create budget → *Zero spend budget* (or a $5 monthly budget) with your email.
3. Pick a region near your users (e.g. **us-east-1**) in the top-right menu and keep using it.
4. EC2 → **Launch instance**:
   - Name: `skyward`
   - AMI: **Ubuntu Server 24.04 LTS**
   - Instance type: **t3.micro** (free-plan eligible)
   - Key pair: *Create new key pair* → `skyward`, RSA, `.pem`. Save the file somewhere safe; you can't download it again. (Alternatively create one locally with `ssh-keygen -t ed25519 -f ~/.ssh/skyward_ec2` and use EC2 → Key pairs → *Import key pair* with the `.pub` file, which is what the current deployment does.)
   - Network settings → *Edit* → security group rules:
     - SSH, port 22, source **Anywhere** (GitHub Actions deploys over SSH; login is key-only)
     - Custom TCP, port **8081**, source **Anywhere** (Vercel calls the API here)
   - Storage: 20 GB gp3
5. EC2 → **Elastic IPs** → Allocate → Associate with the `skyward` instance. This keeps the address fixed across reboots. Note the IP.

### Set up the instance

From the repo folder on your PC (PowerShell or Git Bash), with your key file path and IP:

```bash
scp -i path/to/skyward.pem smart-travel-planner/deploy/ec2-setup.sh ubuntu@YOUR_IP:~
```

```bash
ssh -i path/to/skyward.pem ubuntu@YOUR_IP
```

On the server:

```bash
bash ec2-setup.sh
nano ~/skyward/.env      # paste your SerpAPI key, save with Ctrl+O, exit with Ctrl+X
exit
```

## 2. GitHub: let Actions deploy the backend

Repo → Settings → Secrets and variables → Actions:

| Where | Name | Value |
| --- | --- | --- |
| **Variables** tab | `EC2_HOST` | your Elastic IP (the deploy step is skipped until this is set) |
| **Secrets** tab | `EC2_SSH_KEY` | the whole contents of `skyward.pem`, including the BEGIN/END lines |

Then push to `main` (or run **Actions → Deploy backend → Run workflow**). The workflow builds the image, pushes it to `ghcr.io/<you>/travel-backend`, copies `docker-compose.yml` to the server and restarts it. It finishes once `http://YOUR_IP:8081/api/health` answers.

Check from your PC:

```bash
curl http://YOUR_IP:8081/api/health
```

## 3. Google AI Studio: get a free Gemini key

aistudio.google.com → sign in with Google → **Get API key** → Create API key. No card needed.

The assistant uses `gemini-3.6-flash` and switches to `gemini-3.5-flash-lite` when the free per-minute or per-day quota runs out. Your project's exact free limits are on the AI Studio rate-limit page. Note that on the free tier Google may use prompts to improve its products.

## 4. Vercel: publish the site

1. vercel.com → **Add New → Project** → import the `travel` repo.
2. **Root Directory:** `smart-travel-planner/frontend` (framework is detected as Next.js).
3. **Environment Variables:**

   | Name | Value |
   | --- | --- |
   | `GEMINI_API_KEY` | your AI Studio key |
   | `BACKEND_URL` | `http://YOUR_IP:8081` |

4. **Deploy.** Every push to `main` redeploys automatically.

## Local development

```bash
cp smart-travel-planner/frontend/.env.example smart-travel-planner/frontend/.env.local   # then add your Gemini key
```

Run the backend (`./mvnw spring-boot:run` in `backend/`) and `npm run dev` in `frontend/` as before. To run the backend stack the way production does instead, create `smart-travel-planner/.env` with `DB_PASSWORD`, `SERPAPI_API_KEY` and `JWT_SECRET` (`openssl rand -base64 32`), then:

```bash
docker compose -f smart-travel-planner/docker-compose.yml up --build
```

## Costs and limits to know

- **AWS:** the free plan's credits cover the t3.micro, disk and public IP for the first months. After that, expect roughly $8 (t3.micro) + $3.60 (public IPv4) + $1.60 (20 GB disk) per month. Stop or terminate the instance when you no longer need it.
- **SerpAPI:** every flight search uses a credit. The assistant is capped at 8 searches per message and caches identical searches for 30 minutes.
- **Gemini:** free-tier quotas are per Google Cloud project and reset daily (midnight Pacific). Each visitor is also limited to 30 chat messages per hour (`CHAT_HOURLY_LIMIT`).
- **Security:** port 8081 is open to the internet, so anyone who finds the IP can call the API directly. That's fine for a portfolio project; the next step would be a domain with HTTPS (Caddy or an AWS load balancer) and limiting the port to the proxy.
