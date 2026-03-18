/**
 * 豆包对话导出助手 - Content Script v2.5
 * 使用类名检测角色，精确抓取对话
 */

(function() {
  'use strict';

  // ==================== 存储管理器 ====================
  class StorageManager {
    constructor() {
      this.storage = chrome.storage.local;
    }

    async getConversations() {
      return new Promise((resolve) => {
        this.storage.get(['conversations'], (result) => {
          resolve(result.conversations || {});
        });
      });
    }

    async saveConversation(conversation) {
      const conversations = await this.getConversations();
      conversations[conversation.id] = {
        ...conversations[conversation.id],
        ...conversation,
        updatedAt: Date.now()
      };
      return new Promise((resolve) => {
        this.storage.set({ conversations }, () => {
          console.log('[豆包导出] 对话已保存:', conversation.id);
          resolve(true);
        });
      });
    }
  }

  // ==================== 对话抓取器 ====================
  class ConversationFetcher {
    // 获取当前对话 ID
    getCurrentConversationId() {
      const url = window.location.href;
      const match = url.match(/\/chat\/([^/?#]+)/) ||
                   url.match(/\/conversation\/([^/?#]+)/) ||
                   url.match(/\/c\/([^/?#]+)/);
      return match ? match[1] : `conv_${Date.now()}`;
    }

    // 获取对话标题
    getConversationTitle() {
      let title = document.title
        .replace(' - 豆包', '')
        .replace(' - 字节跳动', '')
        .replace('豆包', '')
        .trim();

      if (!title) {
        const titleSelectors = [
          '[class*="chat-title"]',
          '[class*="conversation-title"]',
          'header h1',
          'main header [class*="title"]'
        ];
        for (const sel of titleSelectors) {
          const el = document.querySelector(sel);
          if (el && el.textContent.trim()) {
            title = el.textContent.trim();
            break;
          }
        }
      }

      return title || `对话 ${new Date().toLocaleDateString('zh-CN')}`;
    }

    // 噪音内容检测
    isNoiseContent(text) {
      const noisePatterns = [
        /^下载豆包/,
        /体验更强大/,
        /电脑版.*AI/,
        /你可以为我做些什么/,
        /你能陪我聊天/,
        /你有什么特别的功能/,
        /选择技能/,
        /发消息或输入/,
        /^\s*$/,
      ];

      const shortQuestions = [
        '地铁车厢里的大风是哪来的',
        '电子设备的护眼模式真的能防近视吗',
        '为什么许多经典动画人物都戴着手套',
        '失眠时数羊反而更清醒',
        '快递的私密发货真能完全保密吗',
        '写一份简洁清晰的工作周报',
        '不洗脸真的能让皮肤变好吗',
        '如何去除水壶里的水垢',
        '为什么薄荷糖中间有一个洞',
        '歌手演唱时戴的耳返',
        '真的存在"易瘦体质"',
        '全国各省的名字为什么这么取',
        '深色和浅色蔬菜营养',
      ];

      for (const pattern of noisePatterns) {
        if (pattern.test(text)) return true;
      }

      for (const q of shortQuestions) {
        if (text.includes(q)) return true;
      }

      return false;
    }

    
    // 核心方法：抓取所有消息
    getMessages() {
      console.log('[豆包导出] 开始抓取消息 v2.5...');

      // 查找消息项 - 使用更精确的选择器
      // 优先使用 item-kDun2N 类，回退到其他 item- 类
      let messageItems = document.querySelectorAll('[class*="item-kDun2N"]');
      if (messageItems.length === 0) {
        messageItems = document.querySelectorAll('[class*="item-"]');
      }
      console.log('[豆包导出] 找到消息项:', messageItems.length);

      const messages = [];

      for (const item of messageItems) {
        // 直接提取内容和角色
        const result = this.extractMessageWithRole(item);
        if (!result) continue;

        const { role, content } = result;

        // 检查噪音
        if (this.isNoiseContent(content)) {
          continue;
        }

        // 检查重复
        const isDuplicate = messages.some(m =>
          m.content === content ||
          (content.length > 50 && m.content.includes(content)) ||
          (m.content.length > 50 && content.includes(m.content))
        );

        if (!isDuplicate) {
          messages.push({ role, content });
          console.log(`[豆包导出] 添加消息: ${role}, 长度: ${content.length}`);
        }
      }

      console.log('[豆包导出] 抓取完成，共', messages.length, '条消息');
      return messages;
    }

    // 提取消息内容和角色
    extractMessageWithRole(item) {
      // 检查用户消息：container-QQkdo4
      const userContainer = item.querySelector('[class*="container-QQkdo4"]');
      if (userContainer) {
        const content = userContainer.textContent?.trim() || '';
        if (content.length >= 5) {
          return { role: 'user', content };
        }
      }

      // 检查助手消息：flow-markdown-body
      const assistantContainer = item.querySelector('[class*="flow-markdown-body"]');
      if (assistantContainer) {
        const content = this.htmlToMarkdown(assistantContainer);
        if (content.length >= 5) {
          return { role: 'assistant', content };
        }
      }

      return null;
    }

    
    // 移除非内容元素
    removeNonContent(element) {
      const removeSelectors = [
        'button', 'svg', 'video', 'audio', 'iframe',
        '[class*="avatar"]', '[class*="icon"]', '[class*="action"]',
        '[class*="toolbar"]', '[class*="copy"]', '[class*="share"]',
        '[class*="like"]', '[class*="feedback"]', '[role="button"]',
        '[class*="suggest-message"]'
      ];

      for (const sel of removeSelectors) {
        element.querySelectorAll(sel).forEach(el => el.remove());
      }
    }

    // HTML转Markdown（保留格式）
    htmlToMarkdown(element) {
      const clone = element.cloneNode(true);
      this.removeNonContent(clone);

      const processNode = (node) => {
        if (node.nodeType === Node.TEXT_NODE) {
          return node.textContent;
        }

        if (node.nodeType !== Node.ELEMENT_NODE) {
          return '';
        }

        const tag = node.tagName.toLowerCase();
        let children = '';
        for (const child of node.childNodes) {
          children += processNode(child);
        }

        switch (tag) {
          case 'br':
            return '\n';
          case 'p':
          case 'div':
            return children + '\n';
          case 'h1':
            return '# ' + children + '\n\n';
          case 'h2':
            return '## ' + children + '\n\n';
          case 'h3':
            return '### ' + children + '\n\n';
          case 'h4':
            return '#### ' + children + '\n\n';
          case 'li':
            return '- ' + children + '\n';
          case 'ul':
          case 'ol':
            return children;
          case 'code':
            if (node.parentElement?.tagName.toLowerCase() === 'pre') {
              return children;
            }
            return '`' + children + '`';
          case 'pre':
            return '\n```\n' + children + '```\n\n';
          case 'strong':
          case 'b':
            return '**' + children + '**';
          case 'em':
          case 'i':
            return '*' + children + '*';
          case 'a':
            const href = node.getAttribute('href') || '';
            return href ? `[${children}](${href})` : children;
          case 'blockquote':
            return children.split('\n').map(line => '> ' + line).join('\n') + '\n';
          default:
            return children;
        }
      };

      let result = processNode(clone);

      // 清理多余空行
      result = result
        .replace(/\n{3,}/g, '\n\n')
        .replace(/[ \t]+/g, ' ')
        .trim();

      return result;
    }

    // 抓取当前对话
    fetchCurrentConversation() {
      const id = this.getCurrentConversationId();
      const title = this.getConversationTitle();
      const messages = this.getMessages();

      if (messages.length === 0) {
        console.warn('[豆包导出] 未找到消息');
        return null;
      }

      return {
        id,
        title,
        model: 'Doubao',
        createdAt: Date.now(),
        messages,
        tags: [],
        starred: false,
        exportedAt: Date.now(),
        sourceUrl: window.location.href
      };
    }
  }

  // ==================== 导出器 ====================
  class Exporter {
    static toMarkdown(conversation) {
      let md = `# ${conversation.title}\n\n`;
      md += `> 导出时间: ${new Date(conversation.exportedAt).toLocaleString('zh-CN')}\n`;
      md += `> 来源: ${conversation.sourceUrl || '豆包 AI'}\n\n`;
      md += `---\n\n`;

      for (const msg of conversation.messages) {
        if (msg.role === 'user') {
          md += `## 用户\n\n${msg.content}\n\n`;
        } else {
          md += `## 豆包\n\n${msg.content}\n\n`;
        }
      }

      return md;
    }

    static downloadMarkdown(conversation) {
      const md = this.toMarkdown(conversation);
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);

      const a = document.createElement('a');
      a.href = url;
      a.download = `${(conversation.title || '对话').replace(/[\\/:*?"<>|]/g, '_')}.md`;
      a.click();

      URL.revokeObjectURL(url);
    }

    static downloadAllMarkdown(conversations) {
      let md = `# 豆包对话导出\n\n`;
      md += `> 导出时间: ${new Date().toLocaleString('zh-CN')}\n`;
      md += `> 共 ${Object.keys(conversations).length} 条对话\n\n`;
      md += `---\n\n`;

      for (const conv of Object.values(conversations)) {
        md += `# ${conv.title}\n\n`;
        for (const msg of (conv.messages || [])) {
          const role = msg.role === 'user' ? '用户' : '豆包';
          md += `**${role}**: ${msg.content}\n\n`;
        }
        md += `\n---\n\n`;
      }

      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);

      const a = document.createElement('a');
      a.href = url;
      a.download = `豆包对话导出_${new Date().toISOString().split('T')[0]}.md`;
      a.click();

      URL.revokeObjectURL(url);
    }
  }

  // ==================== 主控制器 ====================
  class DoubaoExporter {
    constructor() {
      this.fetcher = new ConversationFetcher();
      this.storage = new StorageManager();
      this.init();
    }

    init() {
      chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
        this.handleMessage(message, sender, sendResponse);
        return true;
      });

      this.injectFloatingButton();
      console.log('[豆包导出] 扩展已加载 v2.5');
    }

    async handleMessage(message, sender, sendResponse) {
      switch (message.action) {
        case 'fetchCurrent':
          const conv = this.fetcher.fetchCurrentConversation();
          sendResponse({ success: !!conv, conversation: conv });
          break;

        case 'saveCurrent':
          const currentConv = this.fetcher.fetchCurrentConversation();
          if (currentConv) {
            await this.storage.saveConversation(currentConv);
            sendResponse({ success: true, conversation: currentConv });
          } else {
            sendResponse({ success: false, error: '无法获取当前对话' });
          }
          break;

        case 'getSavedConversations':
          const saved = await this.storage.getConversations();
          sendResponse({ success: true, conversations: saved });
          break;

        case 'exportCurrent':
          const toExport = this.fetcher.fetchCurrentConversation();
          if (toExport) {
            Exporter.downloadMarkdown(toExport);
            sendResponse({ success: true });
          } else {
            sendResponse({ success: false, error: '无法获取当前对话' });
          }
          break;

        case 'exportAll':
          const allConvs = await this.storage.getConversations();
          Exporter.downloadAllMarkdown(allConvs);
          sendResponse({ success: true });
          break;

        case 'getStats':
          const allConversations = await this.storage.getConversations();
          const count = Object.keys(allConversations).length;
          const totalMessages = Object.values(allConversations)
            .reduce((sum, c) => sum + (c.messages?.length || 0), 0);
          sendResponse({ success: true, count, totalMessages });
          break;

        case 'debugDOM':
          const debugInfo = this.debugDOMStructure();
          sendResponse({ success: true, info: debugInfo });
          break;

        default:
          sendResponse({ success: false, error: '未知操作' });
      }
    }

    debugDOMStructure() {
      const info = [];
      info.push(`URL: ${window.location.href}`);
      info.push(`Title: ${document.title}`);

      const main = document.querySelector('main');
      info.push(`\n=== Main 元素 ===`);
      info.push(`存在: ${!!main}`);
      if (main) {
        info.push(`子元素数: ${main.children.length}`);
        info.push(`类名: ${main.className}`);
      }

      info.push(`\n=== 消息选择器测试 ===`);
      const selectors = [
        '[class*="message"]',
        '[class*="chat"]',
        '[class*="msg"]',
        '[class*="bubble"]',
        '[data-role]'
      ];

      for (const sel of selectors) {
        const els = document.querySelectorAll(sel);
        if (els.length > 0) {
          info.push(`${sel}: ${els.length} 个`);
        }
      }

      return info.join('\n');
    }

    injectFloatingButton() {
      if (document.getElementById('doubao-exporter-btn')) return;

      const btn = document.createElement('div');
      btn.id = 'doubao-exporter-btn';
      btn.innerHTML = `
        <button class="doubao-export-fab" title="导出当前对话">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="7 10 12 15 17 10"/>
            <line x1="12" y1="15" x2="12" y2="3"/>
          </svg>
        </button>
      `;

      btn.addEventListener('click', async (e) => {
        e.preventDefault();
        const conv = this.fetcher.fetchCurrentConversation();
        if (conv) {
          await this.storage.saveConversation(conv);
          Exporter.downloadMarkdown(conv);
          this.showToast(`已导出: ${conv.title}`);
        } else {
          this.showToast('无法获取当前对话，请刷新页面重试', 'error');
        }
      });

      document.body.appendChild(btn);
    }

    showToast(message, type = 'success') {
      const toast = document.createElement('div');
      toast.className = `doubao-export-toast doubao-export-toast-${type}`;
      toast.textContent = message;
      document.body.appendChild(toast);

      setTimeout(() => toast.classList.add('doubao-export-toast-show'), 10);

      setTimeout(() => {
        toast.classList.remove('doubao-export-toast-show');
        setTimeout(() => toast.remove(), 300);
      }, 3000);
    }
  }

  // 启动
  const app = new DoubaoExporter();

})();