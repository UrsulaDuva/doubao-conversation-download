# 豆包对话导出助手

一个简洁实用的豆包 AI 对话管理工具，支持导出、备份、搜索你的对话记录。

## 功能特点

| 功能 | 说明 |
|------|------|
| 一键导出 | 将当前对话导出为 Markdown 文件 |
| 本地存储 | 对话保存在浏览器本地，不依赖豆包服务器 |
| 全文搜索 | 搜索所有已保存对话的标题和内容 |
| 标签分类 | 为对话添加标签，方便分类管理 |
| 批量导出 | 一键导出所有已保存的对话 |
| 数据备份 | 支持导入/导出 JSON 格式备份 |
| 悬浮按钮 | 页面右下角快速导出按钮 |

## 安装

### Chrome

1. 下载本仓库或克隆到本地
   ```bash
   git clone https://github.com/UrsulaDuva/doubao-conversation-download.git
   ```
2. 打开 `chrome://extensions/`
3. 开启右上角「开发者模式」
4. 点击「加载已解压的扩展程序」
5. 选择 `doubao-exporter` 文件夹

### Edge

1. 打开 `edge://extensions/`
2. 开启左侧「开发人员模式」
3. 点击「加载解压缩的扩展」
4. 选择 `doubao-exporter` 文件夹

## 使用方法

### 方法一：悬浮按钮

在豆包对话页面，右下角会出现紫色悬浮按钮，点击即可保存并导出当前对话。

### 方法二：扩展弹窗

1. 点击浏览器工具栏的扩展图标
2. 点击「保存当前对话」或「导出当前对话」

### 方法三：对话管理页面

1. 点击扩展图标 → 「打开对话管理」
2. 查看所有已保存的对话
3. 支持搜索、打标签、删除、批量导出

## 导出格式

导出的 Markdown 文件格式：

```markdown
# 对话标题

> 导出时间: 2026年3月18日 14:30
> 来源: https://www.doubao.com/chat/xxx

---

## 用户

用户的消息内容...

## 豆包

豆包的回答内容...
```

## 项目结构

```
doubao-exporter/
├── manifest.json           # 扩展配置 (Manifest V3)
├── background/
│   └── background.js       # Service Worker 后台服务
├── content/
│   ├── content.js          # 对话抓取核心逻辑
│   └── styles.css          # 悬浮按钮样式
├── popup/
│   ├── popup.html          # 弹出面板 UI
│   ├── popup.js            # 弹出面板逻辑
│   └── popup.css           # 弹出面板样式
├── viewer/
│   ├── viewer.html         # 对话管理页面
│   ├── viewer.js           # 管理页面逻辑
│   └── viewer.css          # 管理页面样式
├── icons/                  # 扩展图标
└── README.md
```

## 技术栈

| 技术 | 用途 |
|------|------|
| Chrome Extension Manifest V3 | 扩展架构标准 |
| Vanilla JavaScript | 无框架依赖，轻量高效 |
| Chrome Storage API | 本地数据持久化 |
| CSS3 | 现代化 UI 样式 |
| HTML to Markdown | 格式转换 |

## 实现原理

### 1. 消息抓取机制

扩展通过 Content Script 注入到豆包页面，使用 **CSS 类名选择器** 精确定位消息元素：

```javascript
// 消息容器选择器
const messageItems = document.querySelectorAll('[class*="item-kDun2N"]');

// 用户消息特征：container-QQkdo4
const userContainer = item.querySelector('[class*="container-QQkdo4"]');

// 助手消息特征：flow-markdown-body
const assistantContainer = item.querySelector('[class*="flow-markdown-body"]');
```

### 2. 角色检测逻辑

通过分析豆包页面的 DOM 结构，发现：

- **用户消息**：包含 `container-QQkdo4` 类，消息显示在右侧
- **豆包回复**：包含 `flow-markdown-body` 类，支持 Markdown 渲染

### 3. 数据流程

```
用户点击导出
    ↓
Content Script 抓取 DOM
    ↓
提取消息内容 + 识别角色
    ↓
生成 Markdown 格式
    ↓
触发浏览器下载
    ↓
(可选) 保存到 chrome.storage.local
```

### 4. 存储架构

使用 `chrome.storage.local` 存储对话数据：

```javascript
{
  conversations: {
    [conversationId]: {
      id: string,
      title: string,
      messages: [{ role: 'user' | 'assistant', content: string }],
      tags: string[],
      starred: boolean,
      exportedAt: timestamp,
      sourceUrl: string
    }
  },
  tags: string[]
}
```

### 5. 消息通信

扩展各组件通过 Chrome Message API 通信：

| 组件 | 作用 |
|------|------|
| Popup | 用户交互入口，发送消息到 Content Script |
| Content Script | 执行页面操作，响应消息并返回结果 |
| Background | 管理扩展生命周期，处理全局事件 |

## 常见问题

### 导出的对话内容不完整？

豆包网页版可能会更新 DOM 结构。你可以：

1. 点击扩展图标
2. 点击「调试：查看抓取内容」
3. 查看抓取到的消息数量
4. 如果抓取不完整，请刷新页面后重试

### 如何备份数据？

1. 打开扩展弹窗
2. 点击「导出备份」
3. 需要恢复时，点击「导入数据」

### 支持 Firefox 吗？

目前仅支持 Chromium 内核浏览器（Chrome、Edge 等）。Firefox 需要调整 manifest 配置。

## 开发

```bash
# 克隆仓库
git clone https://github.com/UrsulaDuva/doubao-conversation-download.git

# 在浏览器中加载扩展进行测试
# Chrome: chrome://extensions/ → 加载已解压的扩展程序
```

## 更新日志

### v2.5.0
- 重构角色检测逻辑，使用 CSS 类名精确识别
- 修复用户消息和豆包回复识别错误的问题
- 优化消息抓取性能

### v2.4.0
- 优化 DOM 选择器
- 改进 Markdown 格式转换

### v2.0.0
- 迁移到 Manifest V3
- 新增对话管理页面
- 支持标签和搜索功能

## License

MIT