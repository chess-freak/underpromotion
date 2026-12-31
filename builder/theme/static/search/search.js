// Tag Search Logic - Separated for search.html
document.addEventListener('DOMContentLoaded', () => {
    const urlParams = new URLSearchParams(window.location.search);
    const tag = urlParams.get('tag');
    const resultsContainer = document.getElementById('search-results');
    const titleElement = document.getElementById('search-title');
    const statusContainer = document.getElementById('search-status');
    const searchInput = document.getElementById('search-input');
    const tagList = document.getElementById('search-tags');

    let allData = [];

    // 페이지 로드 시 URL에 tag 파라미터가 있으면 검색창에 즉시 주입
    if (tag && searchInput) {
        searchInput.value = tag;
    }

    const renderResults = (data) => {
        const template = document.getElementById('portfolio-card-template').innerHTML;

        if (data.length > 0) {
            statusContainer.innerHTML = '';
            // 한 번에 바꿔야 요약에 적힌 {title} 같은 글자가 다시 바뀌지 않는다.
            resultsContainer.innerHTML = data.map(item => template
                .replace(/{(url|summary|thumbnail|title)}/g, (_, key) => item[key] || '')
                .replace(/<img src="" [^>]*>/, () => `<span class="thumb-title" aria-hidden="true">${item.title}</span>`)).join('');

            resultsContainer.querySelectorAll('.portfolio-item').forEach((element, index) => {
                if (!data[index].snippet) return;
                const snippet = document.createElement('p');
                snippet.className = 'search-snippet';
                snippet.textContent = data[index].snippet;
                element.querySelector('.portfolio-link').appendChild(snippet);
            });

            // 애니메이션 효과 적용
            setTimeout(() => {
                const items = resultsContainer.querySelectorAll('.portfolio-item');
                items.forEach((item, index) => {
                    item.style.cssText = "opacity: 0; transform: translateY(20px); transition: all 0.5s ease;";
                    setTimeout(() => {
                        item.style.opacity = '1';
                        item.style.transform = 'translateY(0)';
                    }, index * 50);
                });
            }, 100);
        } else {
            resultsContainer.innerHTML = '';
            statusContainer.innerHTML = `
                <div class="no-results" style="padding: 3rem; opacity: 0.6;">
                    <i class="fa fa-folder-open fa-3x mb-3"></i>
                    <p>일치하는 글을 찾지 못했습니다.</p>
                </div>
            `;
        }
    };

    const normalize = (text) => (text || '').normalize('NFC').toLowerCase();

    // 본문에서 찾은 곳의 앞뒤를 잘라 보여준다.
    const excerpt = (body, query) => {
        const at = normalize(body).indexOf(query);
        const start = Math.max(0, at - 30);
        const end = at + query.length + 50;
        return (start > 0 ? '…' : '') + body.slice(start, end).trim() + (end < body.length ? '…' : '');
    };

    // 제목, 요약, 태그에서 찾은 글이 앞에 오고, 본문에서만 찾은 글이 뒤에 온다.
    const searchText = (query) => {
        const has = (text) => normalize(text).includes(query);
        const front = allData.filter(item => has(item.title) || has(item.summary) || item.tags.some(has));
        const inBody = allData.filter(item => !front.includes(item) && has(item.body));
        return [...front, ...inBody.map(item => ({ ...item, snippet: excerpt(item.body, query) }))];
    };

    // 글의 태그를 눌러 들어오면 그 태그가 붙은 글만 보여준다.
    const searchTag = (name) => allData.filter(item => item.tags.some(t => normalize(t) === name));

    // 모든 태그를 글이 많은 것부터 보여준다. 대소문자만 다른 태그는 하나로 센다.
    const renderTags = (current) => {
        const tags = new Map();
        allData.forEach(item => new Map(item.tags.map(t => [normalize(t), t])).forEach((label, name) => {
            const entry = tags.get(name) || { label, count: 0 };
            tags.set(name, { ...entry, count: entry.count + 1 });
        }));
        const sorted = [...tags].sort(([, a], [, b]) => b.count - a.count || a.label.localeCompare(b.label, 'ko'));
        tagList.replaceChildren(...sorted.map(([name, { label, count }]) => {
            const item = document.createElement('li');
            item.className = 'blog-tag';
            const link = document.createElement('a');
            link.href = `?tag=${encodeURIComponent(label)}`;
            link.textContent = `#${label} ${count}`;
            if (name === current) link.setAttribute('aria-current', 'page');
            item.appendChild(link);
            return item;
        }));
    };

    const performSearch = (query, find = searchText) => {
        // 태그 목록은 검색어를 입력하는 동안에는 숨긴다.
        tagList.hidden = Boolean(query) && find !== searchTag;
        if (!query) {
            if (titleElement) titleElement.style.display = 'none';
            statusContainer.innerHTML = '<p class="text-center mt-5" style="opacity: 0.5;">검색할 키워드를 입력하거나 태그를 선택해주세요.</p>';
            resultsContainer.innerHTML = '';
            return;
        }

        const filtered = find(normalize(query));

        if (titleElement) titleElement.style.display = 'block';
        if (titleElement) titleElement.textContent = `"${query}" 검색 결과`;
        renderResults(filtered);
    };

    // 초기 데이터 로드
    fetch('./search.json')
        .then(response => response.json())
        .then(data => {
            allData = data;
            
            if (searchInput.value && searchInput.value !== tag) {
                performSearch(searchInput.value);
            } else if (tag) {
                performSearch(tag, searchTag);
            } else {
                if (titleElement) titleElement.style.display = 'none';
                statusContainer.innerHTML = '<p class="text-center mt-5">검색할 키워드를 입력하거나 태그를 선택해주세요.</p>';
            }
            renderTags(tag && normalize(tag));
        })
        .catch(error => {
            console.error('Error fetching search data:', error);
            statusContainer.innerHTML = '<p class="text-center text-danger">데이터를 불러오는 중 오류가 발생했습니다.</p>';
        });

    // 검색창 입력 이벤트 감지
    searchInput.addEventListener('input', (e) => {
        performSearch(e.target.value);
    });
});