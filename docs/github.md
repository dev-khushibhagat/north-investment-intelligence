# Pushing to GitHub

1. Create an empty repository on github.com (no README, no .gitignore).
2. In this folder:

```bash
git init
git add .
git commit -m "Initial commit: question-led portfolio research prototype"
git branch -M main
git remote add origin https://github.com/<your-username>/<repo-name>.git
git push -u origin main
```

3. In Netlify: **Add new site → Import an existing project → GitHub**, choose the repo, leave the build command empty, publish directory `.`.

Before making the repository public, replace the Google Apps Script URL in `js/config.js` with your own, or anyone could post to the original Sheet.
