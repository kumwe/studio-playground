# Kumwe Studio playground

Open [studio.kumwe.net](https://studio.kumwe.net/) to try the released [Kumwe Studio](https://github.com/kumwe/studio) editor without signing in. Open **Content**, change **Page title** and return to **Blueprint**. Select the illustration on the page to replace it. For a new page, [start blank](https://studio.kumwe.net/?demo=blank) and choose **Hero**, **Feature grid** or **2 columns**. Drag a block from the illustrated library onto the page, or select its tile to insert it.

To try PHP in your browser, open the [PHP demo](https://studio.kumwe.net/php/) and choose **Start PHP preview**. [Kumwe Producer](https://github.com/kumwe/producer) renders edits in that tab. Download your current project before switching. The main editor offers the same preview button only when its Studio version matches Producer’s.

Switch between examples without leaving this tab. **Reset demo** restores all examples, clears the shared website design and removes its remembered copy on this device. Use **Project files → Download project JSON** to keep a draft before following other links or reloading. **Download starter** below the editor provides a self-contained editor and matching notices. Extract it and serve it over HTTP. The Windhoek walking tour opens automatically. Import the bundled `tour.json` to restore the original.

## Open an example

- [Kumwe homepage](https://studio.kumwe.net/?demo=home) uses the website’s text, product cards and original illustrations. Edit the headline in Content, move an image in Outline or replace it using the media library.
- [Workshop registration](https://studio.kumwe.net/?demo=contact) uses the host to build a visitor form from Studio’s Model. Add a field, change the workshop title, then choose **Try form**. Validation is local. Use sample details only.
- [Studio page](https://studio.kumwe.net/?demo=studio) has alternating illustrated sections and an editable cover.
- [Windhoek tour](https://studio.kumwe.net/?demo=tour) pairs a small example with the static public rendering.
- [Blank project](https://studio.kumwe.net/?demo=blank) starts from the unconfigured editor.

[The demo inventory](https://studio.kumwe.net/demos.json) records the links and source revision for the artwork. The [asset builder](brand.mjs) verifies a pinned website archive before copying its images and license notices. Only identifiers from this catalogue resolve. No project supplies arbitrary image URLs. The playground adds a host stylesheet to the editing surface, so the local editor and PHP preview can show the same brand.

## Share a style across examples

On Studio versions offering **Website**, choose **Style → Typography** and set the H1 default. Open **Layout → Footer** to build a footer that follows every page. Use **Pages** to move to another example and see the same design on different content. **Settings** manages site style JSON separately from project files. **Project files → Remember site style on this device** opts into browser storage for the shared profile alone. The [walkthrough](guides/try.md#style-every-example) covers defaults, page exceptions and block choices.

The [font builder](fonts.mjs) packages ten open font families from locked Fontsource packages. The live editor and extracted starters serve these assets from their own origin. No visitor-supplied font URLs or third-party font requests are needed. The PHP demo uses its pinned Studio release and original styling.

## Find the right guide

| Goal                                                        | Start here                                                                          |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Try the sample, a blank page, patterns and mobile views     | [Try the builder](guides/try.md)                                                    |
| Mount Studio or connect an authenticated host               | [Integration](guides/integrate.md)                                                  |
| Render HTML and CSS, then decide which revisions to publish | [Publishing](guides/publish.md) and [reproducible public example](examples/public/) |
| Run JoomEngine PHP-WASM with Producer                       | [Browser PHP](guides/runtime.md)                                                    |
| Design authenticated preview for unsaved changes            | [Live preview design](guides/live-draft.md)                                         |
| Work on the playground or integrate from an agent           | [Agent instructions](AGENTS.md)                                                     |

The public example is a fixed rendering. The playground has no access to an application's private media, database, authentication, saves or publication workflow. A local preview cannot grant access to those resources. The proposed hosted preview operations still require changes to the Studio contract, Producer and the host.

## Run from source

Use Linux, Node.js 24, npm, curl, GNU tar, gzip, zip and unzip. The first build downloads public release artifacts. A local PHP installation and a Studio checkout are unnecessary.

```sh
git clone https://github.com/kumwe/studio-playground.git
cd studio-playground
npm ci --ignore-scripts
npm run build
./node_modules/.bin/playwright install --with-deps chromium
npm test
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

Open [localhost](http://127.0.0.1:8080/). Any static server that serves JavaScript modules and WebAssembly with their usual MIME types can serve `dist/`. Serve only that directory. After source changes, rebuild before testing. The tests also support an installed Chromium through `CHROMIUM_PATH`.

To review a PR before it goes live, download the **studio-playground-pr** artifact with your PR number from the successful [Actions run](https://github.com/kumwe/studio-playground/actions). Extract it, change into the folder containing `index.html` and run `python3 -m http.server 8080 --bind 127.0.0.1`. PR artifacts expire after three days.

## Release policy

| Address    | Selection                                                                                       |
| ---------- | ----------------------------------------------------------------------------------------------- |
| `/`        | Highest stable version. Before the first stable, use Latest.                                    |
| `/latest/` | Highest eligible version by SemVer, including betas and release candidates.                     |
| `/stable/` | Highest stable version. The link appears at the first stable release.                           |
| `/php/`    | Studio pinned to Producer's verified contract. Matching channels also offer PHP preview inline. |

The build reads published `studio-v*` family releases, excluding drafts, mismatched prerelease labels and the quarantined `0.1.0-rc.1`. The [resolver](release.mjs) verifies the archive, detached checksum, release record, asset manifest, JavaScript identities and matching npm publication. The [sample builder](sample.mjs) checks each demo through each release's parser. It may update locks on unused catalogue entries in this repository's example. A change to a block used by the tour, its theme or pattern requires review. Imported visitor files always go directly to Studio.

The [PHP build](php/build.mjs) checks JoomEngine and Producer against pinned hashes and verifies Producer's copy of the matching Studio resources. The PHP demo remains available even when Latest moves ahead. Update the pair and regenerate the [example](examples/public/) together. The deployed `release.json` records exact versions, provenance, checksums and module paths. See `licenses.txt` and `php/LICENSES.txt` in the build for third-party notices.

## Deploy and recover

1. Under [Settings → Pages](https://github.com/kumwe/studio-playground/settings/pages), select **GitHub Actions** as the source. Use `main` for the first deployment and confirm the project URL works.
2. The live site is [studio.kumwe.net](https://studio.kumwe.net/). To restore its custom domain, verify the domain in the organization, then add it under Pages in this repository. Set the DNS CNAME for `studio` to `kumwe.github.io`. Enable **Enforce HTTPS** once the certificate is ready. Follow [GitHub's custom domain instructions](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site).
3. Confirm [the deployed release](https://studio.kumwe.net/release.json), the sample, the PHP preview, the extracted starter and the public example on the deployed origin. All internal URLs work at the domain root and under `/studio-playground/`.

The [workflow](.github/workflows/pages.yml) builds and tests pull requests with read-only access. Only the deployment job can publish. A push to `main` or a manual run on `main` builds and deploys a tested site. The scheduled job checks both release channels once a day at 04:13 in Windhoek (02:13 UTC). GitHub may delay scheduled jobs. No cross-repository secret, commit to Studio or npm publishing permission is needed.

Each build attempt uploads a uniquely named Pages artifact. If only deployment failed, retry the deployment job to reuse the tested build. To pick up a newer Studio release immediately, choose **Run workflow** on `main` in [Studio playground and guides](https://github.com/kumwe/studio-playground/actions/workflows/pages.yml). This also recovers older runs that uploaded multiple artifacts named `github-pages`.

If either release changes, both channels are rebuilt and checked before a single deployment. If a release is incomplete, a checksum differs, a browser test fails or the poll cannot read a valid deployed record, the previous deployment remains in place. Investigate the failed check before using **Run workflow** on `main`. To recover a regression in the playground itself, revert the offending change through a PR. GitHub can [disable schedules after 60 days of inactivity](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule). Re-enable the workflow and run it once on `main` to catch up.

The playground source is [Apache-2.0](LICENSE). Downloaded components retain their respective licenses.
