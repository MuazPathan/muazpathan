import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const DATA_DIR = path.join(__dirname, 'data');
const OUT_PATH = path.join(DATA_DIR, 'github.json');

const QUERY = `
query ProfileData($login: String!, $after: String) {
  user(login: $login) {
    login
    followers {
      totalCount
    }
    pullRequests {
      totalCount
    }
    issues {
      totalCount
    }
    allPublicRepos: repositories(ownerAffiliations: OWNER, privacy: PUBLIC) {
      totalCount
    }
    contributionsCollection {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      totalPullRequestReviewContributions
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
            contributionLevel
            weekday
          }
        }
      }
    }
    repositories(
      first: 100
      ownerAffiliations: OWNER
      privacy: PUBLIC
      isFork: false
      orderBy: { field: STARGAZERS, direction: DESC }
      after: $after
    ) {
      totalCount
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        name
        stargazerCount
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node {
              name
              color
            }
          }
        }
      }
    }
  }
}
`;

async function graphql(token, query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'muazpathan-profile-cards',
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`GitHub GraphQL HTTP ${res.status}: ${body}`);
  }

  const json = await res.json();
  if (json.errors?.length) {
    throw new Error(`GitHub GraphQL errors: ${JSON.stringify(json.errors)}`);
  }
  return json.data;
}

async function main() {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) {
    console.log('No GITHUB_TOKEN provided; skipping GitHub GraphQL fetch.');
    process.exit(0);
  }

  const config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  const username = config.username;
  if (!username) {
    throw new Error('Missing "username" in profile/config.json');
  }

  let after = null;
  let userMeta = null;
  const repoNodes = [];

  while (true) {
    const data = await graphql(token, QUERY, { login: username, after });
    const user = data?.user;
    if (!user) {
      throw new Error(`GitHub user "${username}" not found.`);
    }

    if (!userMeta) {
      userMeta = user;
    }

    const repos = user.repositories;
    repoNodes.push(...(repos?.nodes ?? []));

    if (repos?.pageInfo?.hasNextPage && repos.pageInfo.endCursor) {
      after = repos.pageInfo.endCursor;
    } else {
      break;
    }
  }

  const stars = repoNodes.reduce((sum, repo) => sum + (repo.stargazerCount ?? 0), 0);

  const langMap = new Map();
  for (const repo of repoNodes) {
    for (const edge of repo.languages?.edges ?? []) {
      const name = edge?.node?.name;
      const size = edge?.size ?? 0;
      if (!name || size <= 0) continue;
      const prev = langMap.get(name) ?? { name, size: 0, color: edge.node.color ?? null };
      prev.size += size;
      if (!prev.color && edge.node.color) prev.color = edge.node.color;
      langMap.set(name, prev);
    }
  }

  const totalLangBytes = Array.from(langMap.values()).reduce((sum, l) => sum + l.size, 0);
  const languages = Array.from(langMap.values())
    .sort((a, b) => b.size - a.size)
    .map((l) => ({
      name: l.name,
      size: l.size,
      color: l.color,
      percent: totalLangBytes > 0 ? Number(((l.size / totalLangBytes) * 100).toFixed(2)) : 0,
    }));

  const cc = userMeta.contributionsCollection;
  const output = {
    fetchedAt: new Date().toISOString(),
    username: userMeta.login,
    stats: {
      commits: cc?.totalCommitContributions ?? 0,
      prs: Math.max(cc?.totalPullRequestContributions ?? 0, userMeta.pullRequests?.totalCount ?? 0),
      issues: Math.max(cc?.totalIssueContributions ?? 0, userMeta.issues?.totalCount ?? 0),
      stars,
      repos: userMeta.allPublicRepos?.totalCount ?? repoNodes.length,
      followers: userMeta.followers?.totalCount ?? 0,
    },
    languages,
    calendar: cc?.contributionCalendar ?? { totalContributions: 0, weeks: [] },
  };

  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(output, null, 2) + '\n', 'utf8');
  console.log(`Saved GitHub data for @${username} to ${path.relative(ROOT, OUT_PATH)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
