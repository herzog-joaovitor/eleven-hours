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
can read), starts everything and waits until it is well. It is safe to run again. To run it without questions, or to
replace the token, set `TUNNEL_TOKEN`.

Then, in `deploy/`:

| Task                           | Command                                    |
| ------------------------------ | ------------------------------------------ |
| Follow the logs                | `docker compose logs -f app tunnel`        |
| Update by hand                 | `git pull && docker compose up -d --build` |
| Stop it                        | `docker compose stop`                      |
| Remove it and **all its data** | `docker compose down --volumes`            |

There is nothing to back up. A lost week is planned again when someone asks for it.

## Updating by itself

Every commit on `main` goes live a few minutes after its tests pass on GitHub. The page is built by Cloudflare, and the
server is updated by a task that checks GitHub every two minutes.

That task is shared by all the demos on the same machine, and lives in Line Watch:
[how it works](https://github.com/herzog-joaovitor/line-watch/blob/main/deploy/README.md#updating-by-itself). It has to
be given every project each time it is installed:

```bash
~/line-watch/deploy/auto-update.sh --install ~/inbox-to-order ~/facematch ~/eleven-hours
```

- **Tests fail:** the commit never reaches the server.
- **The build fails on the server:** the version that is running stays up, and the task tries again an hour later.
- **It starts but doesn't work:** nothing puts the old version back. To make this unlikely, GitHub first starts this same
  Compose file, without the tunnel, and plans a week with it. The page also plans by itself while the server is down.

`journalctl -u line-watch-update` shows what the task did. To go back to an older version, revert the commit on `main`.
Don't force-push `main`: the task only moves forward, so it would stop updating.

## Tests

GitHub Actions runs all of these on every push, in one workflow, because the update task waits for any workflow to pass:

| Job          | What it checks                                                                       |
| ------------ | ------------------------------------------------------------------------------------ |
| `checks`     | Types, style, the rest law, the roads and whole weeks                                |
| `browser`    | The page, played in a real browser at desktop and phone sizes                        |
| `server`     | The Java planner against the page's, and the API against a real PostgreSQL           |
| `deployment` | `setup.sh`, and the whole server started from this Compose file and asked for a week |

## The page

Cloudflare Pages builds `web` with `npm test && npm run build` on every push to `main`, and serves `web/dist`. The
variable `VITE_API_URL` holds the server's address.
