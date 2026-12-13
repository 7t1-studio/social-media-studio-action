# Social media studio post

A GitHub Action that publishes or schedules a social media post with
[Social media studio](https://so-me.studio): announce a release on LinkedIn, X, Bluesky,
Mastodon, Facebook, Threads and more straight from a workflow.

It calls the Social media studio REST API (`POST /v1/posts`) with your API key. It has no
dependencies.

## Before you start

1. Connect the social accounts you want to post to in Social media studio.
2. Create an API key (`sk_live_...`) under **Settings → API keys** in the app. The REST API is
   part of the paid plans.
3. Save the key as a repository secret, for example `SOCIAL_MEDIA_STUDIO_API_KEY`.

## Usage

Announce every published release on LinkedIn:

```yaml
name: Announce release

on:
  release:
    types: [published]

jobs:
  announce:
    runs-on: ubuntu-latest
    steps:
      - uses: 7t1-studio/social-media-studio-action@v1.0.0
        with:
          api-key: ${{ secrets.SOCIAL_MEDIA_STUDIO_API_KEY }}
          platform: LINKEDIN
          text: |
            ${{ github.event.release.name }} is out.
            ${{ github.event.release.html_url }}
```

Schedule a post instead of publishing it at once, and add a first comment:

```yaml
      - uses: 7t1-studio/social-media-studio-action@v1.0.0
        with:
          api-key: ${{ secrets.SOCIAL_MEDIA_STUDIO_API_KEY }}
          platform: TWITTER
          text: "Version 2.0 ships today."
          scheduled-at: "2026-12-20T09:00:00Z"
          first-comment: "Changelog: https://example.com/changelog"
```

To post to several platforms, add one step per platform, or use a matrix:

```yaml
    strategy:
      matrix:
        platform: [LINKEDIN, TWITTER, BLUESKY, MASTODON]
    steps:
      - uses: 7t1-studio/social-media-studio-action@v1.0.0
        with:
          api-key: ${{ secrets.SOCIAL_MEDIA_STUDIO_API_KEY }}
          platform: ${{ matrix.platform }}
          text: "Version 2.0 is out: https://example.com/releases/2.0"
```

## Inputs

| Input | Required | Description |
|---|---|---|
| `api-key` | yes | Social media studio API key. Pass it from a secret. |
| `platform` | yes | `TWITTER`, `LINKEDIN`, `LINKEDIN_PAGE`, `FACEBOOK`, `INSTAGRAM`, `THREADS`, `BLUESKY`, `MASTODON`, `TIKTOK`, `YOUTUBE`, `PINTEREST`, `GOOGLE_MY_BUSINESS`, `WORDPRESS`, `DEV_TO`, `DRIBBBLE`, `DISCORD` or `SLACK`. |
| `text` | yes | The post text. It must fit the platform's limit (X 280, Bluesky 300, Threads and Mastodon 500, …). |
| `account-id` | no | The account to post from (`accountId` or `id` from `GET /v1/accounts`). Needed only when the workspace has more than one account on the platform. |
| `post-type` | no | `TEXT` (default), `IMAGE`, `MULTIPLE_IMAGES`, `VIDEO`, `CAROUSEL`, `REEL` or `STORY`. |
| `scheduled-at` | no | ISO 8601 time with a zone. Empty publishes now. |
| `media-file-ids` | no | Comma-separated media library file IDs to attach. |
| `first-comment` | no | A comment posted under the post right after it publishes, where the platform supports one. |
| `meta-data` | no | Platform options as a JSON object, for example `{"devToTitle":"Release 2.0"}` for Dev.to or `{"boardId":"…"}` for Pinterest. |
| `tiktok` | no | TikTok options as a JSON object, for example `{"privacyLevel":"PUBLIC_TO_EVERYONE"}`. A TikTok post needs a privacy level the creator is allowed to use. |
| `api-url` | no | API base URL. Default `https://api.so-me.studio`. |

Instagram and TikTok posts need media, and a TikTok post needs the `tiktok` input; see the
[API reference](https://docs.so-me.studio) for each platform's options.

## Outputs

| Output | Description |
|---|---|
| `post-id` | ID of the created post. |
| `post-status` | Status right after creation (for example `SCHEDULED`). |
| `warnings` | JSON array of warnings from the API, such as a first comment the platform does not take. |

The post publishes in the background. Its result shows in the app's Posts page, and
`GET /v1/posts/{id}` returns it.

## Errors

The step fails with the API's own message when a post is refused, for example a text over the
platform's limit, an account that is not connected, or a key without API access. Nothing is
retried, so a post is never sent twice.

## Links

- API docs: https://docs.so-me.studio
- Privacy: https://so-me.studio/privacy-policy
- Terms: https://so-me.studio/terms-and-conditions
- Support: support@so-me.studio

## License

MIT. See [LICENSE](LICENSE).
