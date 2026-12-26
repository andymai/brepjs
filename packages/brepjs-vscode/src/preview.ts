import * as vscode from 'vscode';
import { tmpdir } from 'node:os';
import type { VerifyReport, ToWebview } from './types.js';
import { getWebviewHtml } from './webviewHtml.js';

function localResourceRoots(extensionUri: vscode.Uri): vscode.Uri[] {
  return [
    vscode.Uri.file(tmpdir()),
    vscode.Uri.joinPath(extensionUri, 'dist', 'webview'),
  ];
}

/**
 * Manages both the sidebar WebviewView and the optional editor-column WebviewPanel.
 * Sends identical messages to whichever views are currently alive.
 *
 * Also implements WebviewViewProvider so it can be registered directly with VS Code
 * for the "brepjs.previewView" sidebar view.
 */
export class BrepPreviewManager implements vscode.Disposable, vscode.WebviewViewProvider {
  // Explicit `| undefined` (not `?`) satisfies exactOptionalPropertyTypes when clearing on dispose
  private sidebarView: vscode.WebviewView | undefined;
  private columnPanel: vscode.WebviewPanel | undefined;
  // Last verify result kept so a view can replay it when it initializes late
  private lastUpdate: { filePath: string; report: VerifyReport; glbPath: string | null } | undefined;
  private revision = 0;

  constructor(private readonly context: vscode.ExtensionContext) {}

  // ── WebviewViewProvider ──────────────────────────────────────────────────

  resolveWebviewView(webviewView: vscode.WebviewView): void {
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: localResourceRoots(this.context.extensionUri),
    };
    this.load(webviewView.webview);
    this.sidebarView = webviewView;

    webviewView.onDidDispose(() => {
      this.sidebarView = undefined;
    });
  }

  // ── Column panel ─────────────────────────────────────────────────────────

  openInColumn(): void {
    if (this.columnPanel) {
      this.columnPanel.reveal(vscode.ViewColumn.Beside);
      return;
    }
    const panel = vscode.window.createWebviewPanel(
      'brepjsPreview',
      'brepjs Preview',
      vscode.ViewColumn.Beside,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: localResourceRoots(this.context.extensionUri),
      },
    );
    this.load(panel.webview);
    this.columnPanel = panel;
    panel.onDidDispose(() => {
      this.columnPanel = undefined;
    });
    this.context.subscriptions.push(panel);
  }

  // When the webview signals it is ready, replay the last cached result so the
  // view is not stuck in idle state when it initializes after the first verify
  // (VS Code lazy-initializes sidebar views, and the user can open the column at
  // any time, so the save-triggered verify has often already completed).
  private load(webview: vscode.Webview): void {
    webview.onDidReceiveMessage((msg: { type: string }) => {
      if (msg.type === 'ready') this.postLastUpdate(webview);
    });
    webview.html = getWebviewHtml(webview, this.context.extensionUri);
  }

  // ── Messaging ────────────────────────────────────────────────────────────

  showLoading(filePath: string): void {
    this.post({ type: 'loading', filePath });
  }

  showError(message: string, filePath: string): void {
    this.post({ type: 'error', message, filePath });
  }

  update(filePath: string, report: VerifyReport, glbPath: string | null): void {
    this.lastUpdate = { filePath, report, glbPath };
    this.revision++;
    if (this.sidebarView) this.postLastUpdate(this.sidebarView.webview);
    if (this.columnPanel) this.postLastUpdate(this.columnPanel.webview);
  }

  private postLastUpdate(webview: vscode.Webview): void {
    if (this.lastUpdate === undefined) return;
    const { filePath, report, glbPath } = this.lastUpdate;
    // Every verify of a part writes the same file, and the webview caches models by URI.
    const glbUri = glbPath
      ? webview
          .asWebviewUri(vscode.Uri.file(glbPath))
          .with({ query: `version=${this.revision}` })
          .toString()
      : null;
    this.postTo(webview, { type: 'update', glbUri, report, filePath });
  }

  private post(message: ToWebview): void {
    if (this.sidebarView) this.postTo(this.sidebarView.webview, message);
    if (this.columnPanel) this.postTo(this.columnPanel.webview, message);
  }

  private postTo(webview: vscode.Webview, message: ToWebview): void {
    void webview.postMessage(message);
  }

  dispose(): void {
    this.columnPanel?.dispose();
  }
}
