# Deployment

The page is a set of files on Cloudflare Pages. The Java server and its database run in Docker on any Linux server, and
a tunnel connects them to Cloudflare. If the server is down, the page plans every week by itself.

| Part   | Address                                        |
| ------ | ---------------------------------------------- |
| Page   | `https://elevenhours.joaovitor-herzog.com`     |
| Server | `https://elevenhours-api.joaovitor-herzog.com` |

## The server

It needs Docker with Compose and about 1 GB of memory to spare. It opens no ports.

1. In the Cloudflare dashboard, create a tunnel. Give it the public hostname `elevenhours-api.joaovitor-herzog.com`,
   pointing to `http://app:8080`.
2. On the server, clone this repository and run `deploy/setup.sh`.

The script makes up a database password, asks for the tunnel's token, saves both in `deploy/.env` (which only your user
can read) and starts everything. It is safe to run again.

Then, in `deploy/`:

| Task                           | Command                                    |
| ------------------------------ | ------------------------------------------ |
| Follow the logs                | `docker compose logs -f app tunnel`        |
| Update                         | `git pull && docker compose up -d --build` |
| Stop it                        | `docker compose stop`                      |
| Remove it and **all its data** | `docker compose down --volumes`            |

There is nothing to back up. A lost week is planned again when someone asks for it.

## The page

Cloudflare Pages builds `web` with `npm test && npm run build` on every push to `main`, and serves `web/dist`. The
variable `VITE_API_URL` holds the server's address.
