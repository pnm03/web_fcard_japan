// Browser fullscreen is optional: focus mode must remain usable when it is denied.
export class QuizFocusMode {
  constructor({ document = globalThis.document, window = globalThis.window, onChange = () => {} } = {}) {
    this.document = document;
    this.window = window;
    this.onChange = onChange;
    this.active = false;
    this.ownsFullscreen = false;
    this.pendingFullscreen = null;
    this.url = "";
    this.historyState = null;
    this.beforeUnload = event => {
      if (!this.active) return;
      event.preventDefault();
      event.returnValue = "";
    };
    this.fullscreenChanged = () => {
      if (!this.document.fullscreenElement) this.ownsFullscreen = false;
      this.notify();
    };
  }

  notify(message = "") {
    const fullscreen = this.document.fullscreenElement === this.document.documentElement;
    const supported = typeof this.document.documentElement.requestFullscreen === "function";
    this.onChange({
      active: this.active,
      fullscreen,
      canRequestFullscreen: supported && !fullscreen,
      message: message || (fullscreen
        ? "Đang tập trung · Toàn màn hình"
        : supported
          ? "Đang tập trung · Có thể bật lại toàn màn hình"
          : "Đang tập trung · Trình duyệt này chỉ hỗ trợ giao diện mở rộng")
    });
  }

  start() {
    if (this.active) return this.pendingFullscreen || Promise.resolve();
    this.active = true;
    this.url = this.window.location.href;
    this.historyState = this.window.history.state;
    this.document.body.classList.add("quiz-focus-active");
    this.window.addEventListener("beforeunload", this.beforeUnload);
    this.document.addEventListener("fullscreenchange", this.fullscreenChanged);
    this.notify();
    return this.requestFullscreen();
  }

  requestFullscreen() {
    if (!this.active) return Promise.resolve();
    if (this.pendingFullscreen) return this.pendingFullscreen;
    const root = this.document.documentElement;
    if (!root.requestFullscreen || this.document.fullscreenElement === root) {
      this.notify();
      return Promise.resolve();
    }
    // Invoke synchronously while the Start/Fullscreen button still has user activation.
    let request;
    try {
      request = root.requestFullscreen();
    } catch (error) {
      request = Promise.reject(error);
    }
    this.pendingFullscreen = Promise.resolve(request)
      .then(async () => {
        this.ownsFullscreen = this.document.fullscreenElement === root;
        if (!this.active) await this.exitOwnedFullscreen();
        else this.notify();
      })
      .catch(() => {
        if (this.active) this.notify("Chưa bật được toàn màn hình. Bạn vẫn có thể làm bài hoặc thử lại.");
      })
      .finally(() => { this.pendingFullscreen = null; });
    return this.pendingFullscreen;
  }

  confirmLeave() {
    return !this.active || this.window.confirm(
      "Bạn đang trong chế độ tập trung. Dừng bài kiểm tra để rời trang? Kết quả các câu đã trả lời vẫn được lưu."
    );
  }

  restoreLocation() {
    if (this.active && this.window.location.href !== this.url) {
      this.window.history.pushState(this.historyState, "", this.url);
    }
  }

  async exitOwnedFullscreen() {
    if (!this.ownsFullscreen) return;
    this.ownsFullscreen = false;
    if (this.document.fullscreenElement === this.document.documentElement) {
      try { await this.document.exitFullscreen(); } catch { /* Browser may already be leaving fullscreen. */ }
    }
  }

  stop() {
    this.active = false;
    this.window.removeEventListener("beforeunload", this.beforeUnload);
    this.document.removeEventListener("fullscreenchange", this.fullscreenChanged);
    this.document.body.classList.remove("quiz-focus-active");
    this.notify();
    return this.exitOwnedFullscreen();
  }
}
