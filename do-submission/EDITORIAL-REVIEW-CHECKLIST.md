# Editorial Review Checklist

Work through this before opening the pull request and again before marking the
draft ready for the editor. Tick each row; where a value is asked for, record
it rather than just ticking.

## 1. Front-matter & metadata

| # | Check | Pass criteria | OK |
|--:|-------|---------------|:--:|
| 1 | YAML front-matter present | Opens and closes with `---` at the top of the file | [ ] |
| 2 | Title matches the H1 | Front-matter `title` equals the first `#` heading | [ ] |
| 3 | Description length | One sentence, ~120-160 characters, states the outcome | [ ] |
| 4 | Tags valid | Use existing platform tags; no invented tags | [ ] |
| 5 | Difficulty & content type set | `difficulty` and `content_type` match the article | [ ] |
| 6 | Software versions pinned | Every tool/OS version the reader needs is listed | [ ] |

## 2. Structure & flow

| # | Check | Pass criteria | OK |
|--:|-------|---------------|:--:|
| 7 | Single H1 | Exactly one `#` heading, at the top | [ ] |
| 8 | Intro states what & why | Reader learns the goal and prerequisites up front | [ ] |
| 9 | Logical heading order | H2/H3 nest correctly, no skipped levels | [ ] |
| 10 | Steps are imperative & numbered | "Step 1 - Provision...", action-first | [ ] |
| 11 | Conclusion recaps outcome | Summarises what was built and the trade-offs | [ ] |

## 3. Technical accuracy

| # | Check | Pass criteria | OK |
|--:|-------|---------------|:--:|
| 12 | Commands run as written | Every command tested on a clean Ubuntu 24.04 host | [ ] |
| 13 | Engine/flags consistent | Prose matches flags (e.g. text says MySQL = `--engine mysql`) | [ ] |
| 14 | Placeholders marked | `<YOUR_DROPLET_IP>` etc. clearly not literal | [ ] |
| 15 | Region/size values current | Slugs (`nyc3`, `s-1vcpu-2gb`, `db-s-1vcpu-1gb`) still valid | [ ] |
| 16 | No secrets in examples | No real keys, tokens, passwords, or IPs | [ ] |
| 17 | Output claims accurate | Described output matches what the command returns | [ ] |

## 4. Formatting

| # | Check | Pass criteria | OK |
|--:|-------|---------------|:--:|
| 18 | Code fences closed & labelled | Every block has a language (` ```bash `) and closes | [ ] |
| 19 | Tables render | Pipe tables valid; preview on GitHub | [ ] |
| 20 | Inline code for identifiers | Commands, files, flags wrapped in backticks | [ ] |
| 21 | Lines not over-long | Prose wraps readably; no runaway lines | [ ] |
| 22 | Links resolve | Every link returns 200, no placeholder URLs left | [ ] |

## 5. Language & style

| # | Check | Pass criteria | OK |
|--:|-------|---------------|:--:|
| 23 | Second person, present tense | "You create...", consistent voice | [ ] |
| 24 | Terms defined on first use | IaaS/PaaS/SaaS spelled out once before the acronym | [ ] |
| 25 | Spelling & grammar | Spell-check clean; consistent US/UK spelling | [ ] |
| 26 | Inclusive, neutral wording | No jargon-gatekeeping, no biased terms | [ ] |

## 6. Submission

| # | Check | Pass criteria | OK |
|--:|-------|---------------|:--:|
| 27 | File path correct | `articles/understanding-cloud-service-models-digitalocean.md` | [ ] |
| 28 | Branch named by topic | e.g. `feature/cloud-models-case-study` | [ ] |
| 29 | Commit message is conventional | `docs: ...` / `feat: ...` prefix | [ ] |
| 30 | PR description filled | Topic summary + target audience per DO template | [ ] |
| 31 | One article per PR | PR contains only this tutorial's changes | [ ] |
| 32 | License/attribution stated | Author and license set and allowed by the program | [ ] |
