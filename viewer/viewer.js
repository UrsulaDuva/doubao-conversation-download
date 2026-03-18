/**
 * 豆包对话导出助手 - Viewer Script
 */

class ConversationViewer {
  constructor() {
    this.conversations = {};
    this.currentId = null;
    this.tags = [];

    this.init();
  }

  async init() {
    // 加载数据
    await this.loadData();

    // 绑定事件
    this.bindEvents();

    // 渲染列表
    this.renderList();

    // 检查 URL 参数
    const params = new URLSearchParams(window.location.search);
    const id = params.get('id');
    if (id && this.conversations[id]) {
      this.showConversation(id);
    }

    // 渲染标签筛选
    this.renderTagFilter();
  }

  async loadData() {
    const data = await chrome.storage.local.get(['conversations', 'tags']);
    this.conversations = data.conversations || {};
    this.tags = data.tags || [];
  }

  async saveData() {
    await chrome.storage.local.set({
      conversations: this.conversations,
      tags: this.tags
    });
  }

  bindEvents() {
    // 搜索
    const searchInput = document.getElementById('search-input');
    let searchTimeout;
    searchInput.addEventListener('input', () => {
      clearTimeout(searchTimeout);
      searchTimeout = setTimeout(() => {
        this.renderList(searchInput.value);
      }, 300);
    });

    // 筛选
    document.getElementById('filter-tag').addEventListener('change', () => {
      this.renderList(searchInput.value);
    });

    document.getElementById('filter-sort').addEventListener('change', () => {
      this.renderList(searchInput.value);
    });

    // 导出全部
    document.getElementById('btn-export-all').addEventListener('click', () => {
      this.exportAll();
    });

    // 详情页按钮
    document.getElementById('btn-star').addEventListener('click', () => {
      this.toggleStar();
    });

    document.getElementById('btn-export-md').addEventListener('click', () => {
      this.exportCurrent();
    });

    document.getElementById('btn-delete').addEventListener('click', () => {
      this.showDeleteModal();
    });

    // 删除弹窗
    document.getElementById('btn-cancel-delete').addEventListener('click', () => {
      this.hideDeleteModal();
    });

    document.getElementById('btn-confirm-delete').addEventListener('click', async () => {
      await this.deleteCurrent();
      this.hideDeleteModal();
    });

    // 添加标签
    const tagInput = document.getElementById('new-tag-input');
    document.getElementById('btn-add-tag').addEventListener('click', () => {
      this.addTag(tagInput.value);
      tagInput.value = '';
    });

    tagInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        this.addTag(tagInput.value);
        tagInput.value = '';
      }
    });
  }

  renderList(searchQuery = '') {
    const container = document.getElementById('conversation-list');
    const tagFilter = document.getElementById('filter-tag').value;
    const sortType = document.getElementById('filter-sort').value;

    let list = Object.entries(this.conversations);

    // 搜索过滤
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      list = list.filter(([id, conv]) => {
        return conv.title?.toLowerCase().includes(query) ||
               conv.messages?.some(m => m.content?.toLowerCase().includes(query));
      });
    }

    // 标签过滤
    if (tagFilter) {
      list = list.filter(([id, conv]) => conv.tags?.includes(tagFilter));
    }

    // 排序
    list.sort(([idA, convA], [idB, convB]) => {
      switch (sortType) {
        case 'oldest':
          return (convA.exportedAt || 0) - (convB.exportedAt || 0);
        case 'title':
          return (convA.title || '').localeCompare(convB.title || '');
        default: // newest
          return (convB.exportedAt || 0) - (convA.exportedAt || 0);
      }
    });

    if (list.length === 0) {
      container.innerHTML = `
        <div class="empty-list">
          <p>${searchQuery ? '未找到匹配的对话' : '暂无保存的对话'}</p>
        </div>
      `;
      return;
    }

    container.innerHTML = list.map(([id, conv]) => `
      <div class="conv-item ${id === this.currentId ? 'active' : ''}" data-id="${id}">
        <div class="conv-title">${this.escapeHtml(conv.title || '无标题')}</div>
        <div class="conv-meta">
          <span>${conv.messages?.length || 0} 条消息</span>
          <span>·</span>
          <span>${this.formatDate(conv.exportedAt)}</span>
        </div>
        ${conv.starred ? '<span class="star-badge">⭐</span>' : ''}
      </div>
    `).join('');

    // 绑定点击事件
    container.querySelectorAll('.conv-item').forEach(item => {
      item.addEventListener('click', () => {
        this.showConversation(item.dataset.id);
      });
    });
  }

  showConversation(id) {
    const conv = this.conversations[id];
    if (!conv) return;

    this.currentId = id;

    // 更新列表选中状态
    document.querySelectorAll('.conv-item').forEach(item => {
      item.classList.toggle('active', item.dataset.id === id);
    });

    // 显示详情
    document.getElementById('empty-state').style.display = 'none';
    const detail = document.getElementById('conversation-detail');
    detail.style.display = 'block';

    // 标题
    document.getElementById('detail-title').textContent = conv.title || '无标题';

    // 元信息
    document.getElementById('detail-date').textContent = this.formatDate(conv.exportedAt);
    document.getElementById('detail-count').textContent = `${conv.messages?.length || 0} 条消息`;

    // 收藏状态
    document.getElementById('btn-star').textContent = conv.starred ? '⭐' : '☆';

    // 标签
    this.renderTags(conv.tags || []);

    // 消息
    this.renderMessages(conv.messages || []);
  }

  renderMessages(messages) {
    const container = document.getElementById('messages-container');

    container.innerHTML = messages.map(msg => `
      <div class="message ${msg.role}">
        <div class="message-role">${msg.role === 'user' ? '🧑 用户' : '🤖 豆包'}</div>
        <div class="message-content">${this.formatContent(msg.content)}</div>
      </div>
    `).join('');
  }

  renderTags(tags) {
    const container = document.getElementById('detail-tags');
    container.innerHTML = tags.map(tag => `
      <span class="tag" data-tag="${this.escapeHtml(tag)}">
        ${this.escapeHtml(tag)}
        <button class="tag-remove" data-tag="${this.escapeHtml(tag)}">×</button>
      </span>
    `).join('');

    // 删除标签事件
    container.querySelectorAll('.tag-remove').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.removeTag(btn.dataset.tag);
      });
    });
  }

  renderTagFilter() {
    const select = document.getElementById('filter-tag');
    select.innerHTML = '<option value="">所有标签</option>' +
      this.tags.map(tag => `<option value="${this.escapeHtml(tag)}">${this.escapeHtml(tag)}</option>`).join('');
  }

  async toggleStar() {
    if (!this.currentId) return;

    const conv = this.conversations[this.currentId];
    conv.starred = !conv.starred;

    await this.saveData();
    document.getElementById('btn-star').textContent = conv.starred ? '⭐' : '☆';
    this.renderList(document.getElementById('search-input').value);
  }

  async addTag(tag) {
    tag = tag.trim();
    if (!tag || !this.currentId) return;

    const conv = this.conversations[this.currentId];
    if (!conv.tags) conv.tags = [];
    if (!conv.tags.includes(tag)) {
      conv.tags.push(tag);
    }

    // 添加到全局标签
    if (!this.tags.includes(tag)) {
      this.tags.push(tag);
    }

    await this.saveData();
    this.renderTags(conv.tags);
    this.renderTagFilter();
  }

  async removeTag(tag) {
    if (!this.currentId) return;

    const conv = this.conversations[this.currentId];
    conv.tags = conv.tags?.filter(t => t !== tag) || [];

    await this.saveData();
    this.renderTags(conv.tags);
  }

  showDeleteModal() {
    document.getElementById('delete-modal').style.display = 'flex';
  }

  hideDeleteModal() {
    document.getElementById('delete-modal').style.display = 'none';
  }

  async deleteCurrent() {
    if (!this.currentId) return;

    delete this.conversations[this.currentId];
    this.currentId = null;

    await this.saveData();

    // 显示空状态
    document.getElementById('conversation-detail').style.display = 'none';
    document.getElementById('empty-state').style.display = 'flex';

    // 刷新列表
    this.renderList();
  }

  exportCurrent() {
    if (!this.currentId) return;

    const conv = this.conversations[this.currentId];
    const md = this.toMarkdown(conv);

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(conv.title || '对话').replace(/[\\/:*?"<>|]/g, '_')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  exportAll() {
    const conversations = Object.values(this.conversations);
    if (conversations.length === 0) {
      alert('没有可导出的对话');
      return;
    }

    let md = `# 豆包对话导出\n\n`;
    md += `> 导出时间: ${new Date().toLocaleString('zh-CN')}\n`;
    md += `> 共 ${conversations.length} 条对话\n\n`;
    md += `---\n\n`;

    for (const conv of conversations) {
      md += `# ${conv.title || '无标题'}\n\n`;
      md += `> 标签: ${conv.tags?.join(', ') || '无'}\n`;
      md += `> 时间: ${this.formatDate(conv.exportedAt)}\n\n`;

      for (const msg of conv.messages || []) {
        const role = msg.role === 'user' ? '用户' : '豆包';
        md += `**${role}**: ${msg.content}\n\n`;
      }
      md += `---\n\n`;
    }

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `豆包对话导出_${new Date().toISOString().split('T')[0]}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  toMarkdown(conv) {
    let md = `# ${conv.title || '无标题'}\n\n`;
    md += `> 导出时间: ${new Date(conv.exportedAt || Date.now()).toLocaleString('zh-CN')}\n`;
    if (conv.tags?.length) {
      md += `> 标签: ${conv.tags.join(', ')}\n`;
    }
    md += `\n---\n\n`;

    for (const msg of conv.messages || []) {
      if (msg.role === 'user') {
        md += `## 用户\n\n${msg.content}\n\n`;
      } else {
        md += `## 豆包\n\n${msg.content}\n\n`;
      }
    }

    return md;
  }

  formatContent(content) {
    // 简单的换行处理
    return content
      .split('\n')
      .map(line => `<p>${this.escapeHtml(line)}</p>`)
      .join('');
  }

  formatDate(timestamp) {
    if (!timestamp) return '未知';
    const date = new Date(timestamp);
    return date.toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
}

// 启动
new ConversationViewer();