// GitHub API测试脚本
// 获取当前用户的仓库列表

var result = fetch("https://api.github.com/user/repos?per_page=10", {
  "headers": {
    "Accept": "application/vnd.github.v3+json",
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36"
  },
  "method": "GET",
  "credentials": "include"
});

result.then(response => {
  if (!response.ok) {
    throw new Error('API Error: ' + response.status);
  }
  return response.json();
}).then(data => {
  // 简化输出，只保留关键信息
  const simplified = data.map(repo => ({
    name: repo.name,
    owner: repo.owner.login,
    description: repo.description,
    stars: repo.stargazers_count,
    language: repo.language,
    updated_at: repo.updated_at
  }));
  console.log(JSON.stringify(simplified, null, 2));
}).catch(err => {
  console.log(JSON.stringify({ error: err.message }));
});
