/**
 * 豆包对话导出助手 - Background Service Worker
 */

// 安装事件
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    // 初始化存储
    chrome.storage.local.set({
      conversations: {},
      tags: [],
      settings: {
        autoSave: false,
        showFloatingButton: true
      }
    });
    console.log('[豆包导出] 扩展已安装');
  }
});

// 监听消息
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'openViewer') {
    chrome.tabs.create({
      url: chrome.runtime.getURL('viewer/viewer.html')
    });
  }
  return false;
});

// 点击图标时的行为（如果没有 popup）
chrome.action.onClicked.addListener((tab) => {
  if (tab.url?.includes('doubao.com')) {
    // 在豆包页面，发送消息触发保存
    chrome.tabs.sendMessage(tab.id, { action: 'saveCurrent' });
  } else {
    // 打开豆包
    chrome.tabs.create({ url: 'https://www.doubao.com/' });
  }
});

console.log('[豆包导出] Background service worker 已启动');