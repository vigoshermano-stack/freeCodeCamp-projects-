# Step-by-Step GitHub Submission Workflow

DigitalOcean handles community technical submissions via GitHub pull requests
on their public repositories (or their
[Community Writer Portal](https://www.digitalocean.com/community/write-for-donations)).

The article to submit is in
[`articles/understanding-cloud-service-models-digitalocean.md`](articles/understanding-cloud-service-models-digitalocean.md).

Here is how to submit it using Git and GitHub.

---

## Method 1: Submitting Directly via GitHub Web UI (Easiest)

1. **Fork the DigitalOcean Community repository**
   * Go to the official DigitalOcean Community content repository, or create a
     draft in your own dedicated repository `digitalocean-write-for-donations`.
2. **Create a new branch**
   * Name your branch after the topic: `feature/cloud-models-case-study`.
3. **Add your file**
   * In your repository branch, click **Add File** > **Create new file**.
   * Name the file: `articles/understanding-cloud-service-models-digitalocean.md`.
   * Paste the Markdown draft from this package.
4. **Commit the changes**
   * Commit message: `docs: add comprehensive tutorial on cloud service models and DO case study`.
5. **Open a Pull Request (PR)**
   * Click **Compare & Pull Request**.
   * Fill out the DO submission template in the PR description:
     * **Topic Summary:** Explains IaaS, PaaS, SaaS, and Cloud Deployment
       Modes with a practical DO CLI case study.
     * **Target Audience:** Sysadmins and developers entering Cloud Engineering.

---

## Method 2: Execution via Git Terminal Commands

```bash
# 1. Clone your repository
git clone https://github.com/<YOUR_GITHUB_USERNAME>/digitalocean-write-for-donations.git
cd digitalocean-write-for-donations

# 2. Create a fresh branch
git checkout -b tutorial/cloud-service-models

# 3. Copy the article into the repo (from this package)
mkdir -p articles
cp /path/to/understanding-cloud-service-models-digitalocean.md articles/

# 4. Stage and commit
git add articles/understanding-cloud-service-models-digitalocean.md
git commit -m "feat: add DO Write tutorial on Cloud Service Models (IaaS, PaaS, SaaS)"

# 5. Push to GitHub
git push origin tutorial/cloud-service-models

# 6. Open the Pull Request on GitHub online
#    GitHub prints a "Compare & pull request" link after the push.
```

---

## Submitting through the DigitalOcean editorial team

If you submit via the Community Writer Portal instead of a repo PR:

1. Apply through the Write for DOnations program.
2. Once accepted, the editorial team assigns an editor and a shared draft.
3. Paste the contents of the article file as your draft.
4. Address editorial review comments on the draft and resubmit until approved.
