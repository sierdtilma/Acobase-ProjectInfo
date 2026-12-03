const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const ts = require("typescript");

class Element {
    constructor(tagName) {
        this.tagName = tagName;
        this.children = [];
        this.listeners = {};
        this.style = { setProperty() {} };
    }

    appendChild(child) {
        child.parent = this;
        this.children.push(child);
    }

    replaceChildren() {
        this.children = [];
    }

    setAttribute() {}

    addEventListener(type, listener) {
        (this.listeners[type] ||= []).push(listener);
    }

    getBoundingClientRect() {
        return { left: 10, bottom: 20 };
    }

    dispatch(event) {
        event.currentTarget = this;
        for (const listener of this.listeners[event.type] || []) listener(event);
        if (this.parent) this.parent.dispatch(event);
    }
}

function createVisual(allowInteractions = true) {
    const source = fs.readFileSync(path.join(__dirname, "..", "src", "visual.ts"), "utf8");
    const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
    const exports = {};
    const dependencies = {
        "powerbi-visuals-utils-formattingutils": {},
        "powerbi-visuals-utils-formattingmodel": {
            FormattingSettingsService: class {
                populateFormattingSettingsModel() { return { titleCard: { text: { value: "" } } }; }
            }
        },
        "./../style/visual.less": {},
        "./settings": { VisualFormattingSettingsModel: class {} }
    };
    vm.runInNewContext(output, {
        exports,
        require: (name) => {
            if (!(name in dependencies)) throw new Error(`Unexpected dependency: ${name}`);
            return dependencies[name];
        },
        document: { createElement: (tag) => new Element(tag) }
    });

    const calls = [];
    const selectionId = { id: "row" };
    const root = new Element("root");
    const host = {
        hostCapabilities: { allowInteractions },
        createSelectionManager: () => ({
            showContextMenu: (...args) => { calls.push(args); },
            select() {}
        }),
        createSelectionIdBuilder: () => ({
            withTable() { return this; },
            createSelectionId() { return selectionId; }
        }),
        tooltipService: { enabled: () => false },
        eventService: { renderingStarted() {}, renderingFinished() {}, renderingFailed() {} }
    };
    const visual = new exports.Visual({ element: root, host });
    visual.applyStyles = () => {};
    visual.formatValue = (value) => String(value);
    visual.update({ dataViews: [{ table: { columns: [{ roles: { project: true } }], rows: [["Example"]] } }] });
    return { root, calls, selectionId };
}

function contextMenu(target, x = 45, y = 60) {
    const event = {
        type: "contextmenu", clientX: x, clientY: y, defaultPrevented: false,
        preventDefault() { this.defaultPrevented = true; }
    };
    target.dispatch(event);
    return event;
}

test("empty space and non-data content open the basic menu once", () => {
    const { root, calls } = createVisual();
    const container = root.children[0];
    for (const target of [root, container, container.children[0].children[0].children[1].children[0].children[0]]) {
        const event = contextMenu(target);
        assert.equal(event.defaultPrevented, true);
    }
    assert.equal(calls.length, 3);
    for (const [identity, position, role] of calls) {
        assert.equal(Object.keys(identity).length, 0);
        assert.equal(position.x, 45);
        assert.equal(position.y, 60);
        assert.equal(role, undefined);
    }
});

test("data cells retain their data-point menu without also opening the basic menu", () => {
    const { root, calls, selectionId } = createVisual();
    const value = root.children[0].children[0].children[0].children[1].children[1].children[1];
    const event = contextMenu(value);
    assert.equal(event.defaultPrevented, true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0][0], selectionId);
    assert.equal(calls[0][1].x, 45);
    assert.equal(calls[0][1].y, 60);
    assert.equal(calls[0][2], "project");
});

test("disabled interactions do not open or suppress a context menu", () => {
    const { root, calls } = createVisual(false);
    const event = contextMenu(root.children[0]);
    assert.equal(event.defaultPrevented, false);
    assert.equal(calls.length, 0);
});
