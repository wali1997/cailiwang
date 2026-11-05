"""Scrapling 冒烟测试（v0.5 API）：静态 / 隐身抓取器"""
import os

PROXY = (
    os.environ.get("TEST_PROXY")
    or os.environ.get("HTTPS_PROXY")
    or os.environ.get("https_proxy")
)
URL = "https://example.com"


def check(name, fn):
    try:
        page = fn()
        titles = page.css("title::text")
        title = str(titles[0]).strip() if len(titles) else "<无 title>"
        h1 = page.css("h1::text")
        print(f"[OK]   {name}: status={page.status} title={title!r} h1={str(h1[0]).strip() if len(h1) else '-'!r}")
    except Exception as e:
        print(f"[FAIL] {name}: {type(e).__name__}: {e}")


def static_test():
    from scrapling.fetchers import Fetcher
    return Fetcher.get(URL, proxy=PROXY, timeout=30)


def stealth_test():
    from scrapling.fetchers import StealthyFetcher
    return StealthyFetcher.fetch(URL, proxy=PROXY, headless=True)


if __name__ == "__main__":
    print("--- static (curl_cffi) ---")
    check("StaticFetcher", static_test)
    print("--- stealth (patchright chromium) ---")
    check("StealthyFetcher", stealth_test)
