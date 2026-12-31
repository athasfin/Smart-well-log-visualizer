"""Optional end-to-end check. Run from the project root with Playwright Chromium."""
import os
from pathlib import Path

from playwright.sync_api import sync_playwright


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
    page = browser.new_page(viewport={"width": 1440, "height": 1110})
    page.set_default_timeout(5000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(Path("index.html").resolve().as_uri())
    click = page.click
    content = page.inner_text
    assert "39.25" in content("#stats")
    if os.environ.get("CAPTURE"):
        page.screenshot(path="docs/workspace.png", full_page=True)
    page.focus("#log")
    cursor = content("#readout")
    page.keyboard.press("ArrowDown")
    assert content("#readout") != cursor
    page.keyboard.press("Enter")
    assert "Pinned" in content("#hint")
    page.keyboard.press("Escape")
    click(".jump")
    assert "Zoomed" in content("#display")
    click("#resetZoom")
    click("#edit")
    page.fill("[name=clean]", "150")
    click("#config button")
    assert "Shale" in content("#error")
    page.fill("[name=clean]", "25")
    page.fill("[name=rw]", "0.16")
    click("#config button")
    assert "0.16" in content("#params")
    click("#reset")
    page.focus("#sMax")
    page.keyboard.press("Home")
    assert "0.00" in content("#stats")
    click("#reset")
    for section in ["cross", "zones", "qc", "ml"]:
        click(f"[data-tab={section}]")
        if section == "cross":
            assert page.locator("#display canvas").count() == 2
        if section == "zones":
            assert page.locator("tbody tr").count() == 24
        if section == "qc":
            assert "39.25" in content("#sensitivity")
    page.select_option("#group", "NOLAN")
    assert "42.9%" in content(".scores")
    with page.expect_download() as dl:
        click("#export")
    assert len(dl.value.path().read_text().splitlines()) == 10
    for path, label in [("examples/clean-sand.las", "0.23"), ("sample_well_log.csv", "—")]:
        click("#upload")
        page.set_input_files("#file", path)
        click("#importForm button")
        page.wait_for_selector("dialog", state="hidden")
        assert label in content("#stats")
        click("#export")
        for button, suffix in [("rows", ".csv"), ("intervals", ".csv"), ("report", ".txt")]:
            with page.expect_download() as dl:
                click("#" + button)
            assert dl.value.suggested_filename.endswith(suffix)
            assert len(dl.value.path().read_text().splitlines()) > 1
        click("#close")
    click("#upload")
    page.set_input_files("#file", {"name": "bad.csv", "mimeType": "text/csv", "buffer": b"x,y\n1,2"})
    click("#importForm button")
    page.wait_for_selector("#error")
    assert "RHOB" in content("#error")
    click("#demo")
    for width in (390, 768, 1024, 1170):
        page.set_viewport_size({"width": width, "height": 820})
        page.wait_for_timeout(160)
        for tab in ("logs", "zones", "cross", "ml", "qc"):
            click(f"[data-tab={tab}]")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width, tab)
    assert not errors, errors
    print("Browser checks passed for navigation, model, imports, exports and responsive layouts.")
    browser.close()
