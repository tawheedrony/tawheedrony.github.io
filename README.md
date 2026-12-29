# tawheedrony.github.io

Personal website, <https://tawheedrony.github.io>, built with [Jekyll](https://jekyllrb.com/). The design is adapted from [Jon Barron's website](https://github.com/jonbarron/jonbarron.github.io).

| What                  | Where                       |
| --------------------- | --------------------------- |
| Home page, papers     | `index.html`                |
| News items            | `_news/` (one file each)    |
| Blog posts            | `_posts/YYYY-MM-DD-name.md` (start from `_drafts/post-template.md`) |
| Styles                | `assets/css/barron.css`, `assets/css/blog.css` |
| Project pages         | `projects/<name>/` (standalone) |
| CV                    | `cv/resume.tex` → `assets/pdf/TawheedIslam_Resume.pdf` (rebuild with `./cv/build.sh`, needs Docker) |

## Local development

With Docker:

```sh
docker compose up --build
```

Then open <http://localhost:4000>. Edits reload the page automatically; rebuild the image (`--build`) after changing the `Gemfile`.

To preview drafts too: `docker compose run --rm --service-ports site bundle exec jekyll serve --host 0.0.0.0 --drafts`.

Without Docker: `bundle install && bundle exec jekyll serve --livereload`.

Deploys to GitHub Pages on push to `master` via `.github/workflows/deploy.yml`.
