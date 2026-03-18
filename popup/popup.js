/**
 * 豆包对话导出助手 - Popup Script v2.2
 */

document.addEventListener('DOMContentLoaded', () => {
  initStats();
  bindEvents();
});

// 初始化统计数据
async function initStats() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const isDoubao = tab?.url?.includes('doubao.com');

    const stats = await sendMessage({ action: 'getStats' });
    if (stats.success) {
      document.getElementById('conv-count').textContent = stats.count;
      document.getElementById('msg-count').textContent = stats.totalMessages;
    }

    const saveBtn = document.getElementById('btn-save-current');
    const exportBtn = document.getElementById('btn-export-current');
    const debugBtn = document.getElementById('btn-debug');

    if (!isDoubao) {
      saveBtn.disabled = true;
      exportBtn.disabled = true;
      debugBtn.disabled = true;
      saveBtn.title = '请在豆包页面使用';
      exportBtn.title = '请在豆包页面使用';
      debugBtn.title = '请在豆包页面使用';
    }
  } catch (e) {
    console.error('初始化失败:', e);
  }
}

// 绑定事件
function bindEvents() {
  // 保存当前对话
  document.getElementById('btn-save-current').addEventListener('click', async () => {
    const result = await sendMessage({ action: 'saveCurrent' });
    if (result.success) {
      showToast(`已保存: ${result.conversation.title}`, 'success');
      await initStats();
    } else {
      showToast(result.error || '保存失败', 'error');
    }
  });

  // 导出当前对话
  document.getElementById('btn-export-current').addEventListener('click', async () => {
    const result = await sendMessage({ action: 'exportCurrent' });
    if (!result.success) {
      showToast(result.error || '导出失败', 'error');
    }
  });

  // 调试按钮
  document.getElementById('btn-debug').addEventListener('click', async () => {
    await showDebugInfo();
  });

  // 导出全部
  document.getElementById('btn-export-all').addEventListener('click', async () => {
    const result = await sendMessage({ action: 'exportAll' });
    if (!result.success) {
      showToast(result.error || '导出失败', 'error');
    }
  });

  // 打开管理页面
  document.getElementById('btn-open-manager').addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('viewer/viewer.html') });
  });

  // 搜索
  const searchInput = document.getElementById('search-input');
  const searchBtn = document.getElementById('btn-search');

  const doSearch = async () => {
    const query = searchInput.value.trim();
    if (!query) {
      document.getElementById('search-results').innerHTML = '';
      return;
    }

    const result = await sendMessage({ action: 'search', query });
    if (result.success) {
      renderSearchResults(result.results);
    }
  };

  searchBtn.addEventListener('click', doSearch);
  searchInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') doSearch();
  });

  // 导入
  document.getElementById('btn-import').addEventListener('click', () => {
    document.getElementById('import-file').click();
  });

  document.getElementById('import-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    try {
      const text = await file.text();
      const data = JSON.parse(text);

      if (!data.conversations) {
        showToast('无效的备份文件', 'error');
        return;
      }

      const existing = await chrome.storage.local.get(['conversations']);
      const conversations = existing.conversations || {};

      let imported = 0;
      for (const conv of data.conversations) {
        if (conv.id && conv.messages) {
          conversations[conv.id] = conv;
          imported++;
        }
      }

      await chrome.storage.local.set({ conversations });
      showToast(`已导入 ${imported} 条对话`, 'success');
      await initStats();
    } catch (e) {
      showToast('导入失败: ' + e.message, 'error');
    }

    e.target.value = '';
  });

  // 清除数据
  document.getElementById('btn-clear').addEventListener('click', async () => {
    if (confirm('确定要清除所有已保存的对话吗？此操作不可恢复！')) {
      await chrome.storage.local.set({ conversations: {}, tags: [] });
      showToast('数据已清除', 'success');
      await initStats();
    }
  });

  // 调试弹窗关闭
  document.getElementById('btn-close-debug').addEventListener('click', hideDebugModal);
  document.getElementById('btn-close-debug-2').addEventListener('click', hideDebugModal);
  document.getElementById('btn-copy-debug').addEventListener('click', copyDebugInfo);
}

// 显示调试信息
async function showDebugInfo() {
  const modal = document.getElementById('debug-modal');
  modal.style.display = 'flex';

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  document.getElementById('debug-url').textContent = tab?.url || '未知';

  // 获取抓取结果
  const result = await sendMessage({ action: 'fetchCurrent' });

  if (result.success && result.conversation) {
    const conv = result.conversation;
    document.getElementById('debug-title').textContent = conv.title;
    document.getElementById('debug-count').textContent = conv.messages?.length || 0;

    const output = conv.messages?.map((m, i) =>
      `[${i + 1}] ${m.role === 'user' ? '用户' : '豆包'}:\n${m.content}\n`
    ).join('\n---\n') || '无消息';

    document.getElementById('debug-output').textContent = output;
  } else {
    document.getElementById('debug-title').textContent = '获取失败';
    document.getElementById('debug-count').textContent = '0';
    document.getElementById('debug-output').textContent = result.error || '无法获取对话';
  }

  // 获取 DOM 结构分析
  const domInfo = await sendMessage({ action: 'debugDOM' });
  document.getElementById('debug-dom-output').textContent = domInfo.info || '无信息';
}

function hideDebugModal() {
  document.getElementById('debug-modal').style.display = 'none';
}

async function copyDebugInfo() {
  const url = document.getElementById('debug-url').textContent;
  const title = document.getElementById('debug-title').textContent;
  const count = document.getElementById('debug-count').textContent;
  const messages = document.getElementById('debug-output').textContent;
  const dom = document.getElementById('debug-dom-output').textContent;

  const text = `=== 豆包导出调试信息 ===
URL: ${url}
标题: ${title}
消息数: ${count}

=== 消息内容 ===
${messages}

=== DOM 分析 ===
${dom}
`;

  try {
    await navigator.clipboard.writeText(text);
    showToast('已复制到剪贴板', 'success');
  } catch (e) {
    showToast('复制失败', 'error');
  }
}

// 发送消息到 content script
async function sendMessage(message) {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (!tab?.id) {
      return { success: false, error: '无法获取当前标签页' };
    }

    return await chrome.tabs.sendMessage(tab.id, message);
  } catch (e) {
    return { success: false, error: e.message };
  }
}

// 渲染搜索结果
function renderSearchResults(results) {
  const container = document.getElementById('search-results');

  if (results.length === 0) {
    container.innerHTML = '<div class="no-results">未找到匹配的对话</div>';
    return;
  }

  container.innerHTML = results.map(r => `
    <div class="search-result-item" data-id="${r.conversation.id}">
      <div class="result-title">${escapeHtml(r.conversation.title)}</div>
      <div class="result-meta">
        ${r.matchType === 'title' ? '标题匹配' : '内容匹配'}
        · ${r.conversation.messages?.length || 0} 条消息
      </div>
    </div>
  `).join('');

  container.querySelectorAll('.search-result-item').forEach(item => {
    item.addEventListener('click', () => {
      const id = item.dataset.id;
      chrome.tabs.create({
        url: chrome.runtime.getURL(`viewer/viewer.html?id=${id}`)
      });
    });
  });
}

// 显示提示
function showToast(message, type = 'info') {
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  document.body.appendChild(toast);

  setTimeout(() => toast.classList.add('show'), 10);
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, 2000);
}

// HTML 转义
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}