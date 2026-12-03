"use strict";

import powerbi from "powerbi-visuals-api";
import { valueFormatter } from "powerbi-visuals-utils-formattingutils";
import { FormattingSettingsService } from "powerbi-visuals-utils-formattingmodel";
import "./../style/visual.less";
import { TextStyleSettings, VisualFormattingSettingsModel } from "./settings";

import DataViewMetadataColumn = powerbi.DataViewMetadataColumn;
import PrimitiveValue = powerbi.PrimitiveValue;
import IVisual = powerbi.extensibility.visual.IVisual;
import VisualConstructorOptions = powerbi.extensibility.visual.VisualConstructorOptions;
import VisualUpdateOptions = powerbi.extensibility.visual.VisualUpdateOptions;

const FIELDS = [
    { role: "project", label: "Project" },
    { role: "projectnummer", label: "Projectnummer" },
    { role: "adviseur", label: "Adviseur" },
    { role: "datumMetingen", label: "Datum metingen" },
    { role: "meetnorm", label: "Meetnorm" }
] as const;

export class Visual implements IVisual {
    private readonly container: HTMLElement;
    private readonly host: powerbi.extensibility.visual.IVisualHost;
    private readonly selectionManager: powerbi.extensibility.ISelectionManager;
    private readonly formattingSettingsService = new FormattingSettingsService();
    private formattingSettings = new VisualFormattingSettingsModel();

    constructor(options: VisualConstructorOptions | undefined) {
        if (!options) throw new Error("Visual options are required");
        this.host = options.host;
        this.selectionManager = this.host.createSelectionManager();
        this.container = document.createElement("div");
        this.container.className = "projectinfo";
        options.element.appendChild(this.container);
        options.element.addEventListener("contextmenu", (event) => {
            if (event.defaultPrevented || this.host.hostCapabilities.allowInteractions === false) return;
            event.preventDefault();
            void this.selectionManager.showContextMenu({}, { x: event.clientX, y: event.clientY });
        });
    }

    public update(options: VisualUpdateOptions): void {
        this.host.eventService.renderingStarted(options);
        try {
            this.renderContent(options);
            this.host.eventService.renderingFinished(options);
        } catch (error) {
            this.host.eventService.renderingFailed(options, String(error));
            throw error;
        }
    }

    private renderContent(options: VisualUpdateOptions): void {
        const dataView = options.dataViews?.[0];
        this.formattingSettings = this.formattingSettingsService.populateFormattingSettingsModel(VisualFormattingSettingsModel, dataView);
        this.applyStyles();
        this.container.replaceChildren();

        const table = dataView?.table;
        if (!table?.columns.length) {
            this.renderEmpty("Voeg projectgegevens toe aan de visual.");
            return;
        }

        const columns = document.createElement("div");
        columns.className = "projectinfo-columns";

        for (const [start, end] of [[0, 2], [2, FIELDS.length]]) {
            const element = document.createElement("table");
            element.className = "projectinfo-table";
            const body = document.createElement("tbody");

            if (start === 0) {
                const columnGroup = document.createElement("colgroup");
                const labelColumn = document.createElement("col");
                labelColumn.className = "projectinfo-label-column";
                columnGroup.appendChild(labelColumn);
                columnGroup.appendChild(document.createElement("col"));
                element.appendChild(columnGroup);

                const row = document.createElement("tr");
                const title = document.createElement("td");
                title.className = "projectinfo-title";
                title.colSpan = 2;
                title.textContent = this.formattingSettings.titleCard.text.value;
                row.appendChild(title);
                body.appendChild(row);
            }

            for (const field of FIELDS.slice(start, end)) {
                const columnIndex = table.columns.findIndex((column) => Boolean(column.roles?.[field.role]));
                if (columnIndex < 0) continue;

                const row = document.createElement("tr");
                const label = document.createElement("th");
                label.scope = "row";
                label.textContent = field.label;
                row.appendChild(label);

                const value = document.createElement("td");
                const rowIndex = table.rows?.findIndex((sourceRow) => sourceRow[columnIndex] !== null && sourceRow[columnIndex] !== undefined) ?? -1;
                const rawValue = rowIndex >= 0 ? table.rows?.[rowIndex][columnIndex] : undefined;
                const formattedValue = field.role === "datumMetingen"
                    ? this.formatDateValue(rawValue, table.columns[columnIndex])
                    : this.formatValue(rawValue, table.columns[columnIndex]);
                value.textContent = formattedValue;
                value.setAttribute("aria-label", `${field.label}: ${formattedValue}`);

                if (this.host.tooltipService.enabled()) {
                    value.addEventListener("mouseenter", (event) => this.showTooltip(event, field.label, formattedValue));
                    value.addEventListener("mouseleave", () => this.host.tooltipService.hide({ isTouchEvent: false, immediately: true }));
                    value.addEventListener("focus", (event) => this.showTooltip(event, field.label, formattedValue));
                    value.addEventListener("blur", () => this.host.tooltipService.hide({ isTouchEvent: false, immediately: true }));
                }

                if (this.host.hostCapabilities.allowInteractions !== false && rowIndex >= 0) {
                    const selectionId = this.host.createSelectionIdBuilder().withTable(table, rowIndex).createSelectionId();
                    value.tabIndex = 0;
                    value.addEventListener("click", (event) => {
                        void this.selectionManager.select(selectionId, (event as MouseEvent).ctrlKey);
                    });
                    value.addEventListener("contextmenu", (event) => this.showContextMenu(event, selectionId, field.role));
                    value.addEventListener("keydown", (event) => {
                        if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            void this.selectionManager.select(selectionId, event.ctrlKey);
                        } else if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
                            this.showContextMenu(event, selectionId, field.role);
                        }
                    });
                }

                row.appendChild(value);
                body.appendChild(row);
            }

            element.appendChild(body);
            columns.appendChild(element);
        }

        this.container.appendChild(columns);
    }

    public getFormattingModel(): powerbi.visuals.FormattingModel {
        return this.formattingSettingsService.buildFormattingModel(this.formattingSettings);
    }

    private formatValue(value: PrimitiveValue | undefined, column: DataViewMetadataColumn): string {
        if (value === null || value === undefined) return "";
        return valueFormatter.create({ format: column.format }).format(value);
    }

    private formatDateValue(value: PrimitiveValue | undefined, column: DataViewMetadataColumn): string {
        if (value === null || value === undefined) return "";
        const dateValue = typeof value === "string" ? new Date(value) : value;
        if (dateValue instanceof Date && !Number.isNaN(dateValue.getTime())) {
            return valueFormatter.create({ format: "dd-MM-yyyy", cultureSelector: this.host.locale }).format(dateValue);
        }
        return this.formatValue(value, column);
    }

    private showTooltip(event: Event, label: string, value: string): void {
        if (!value) return;
        const target = event.currentTarget as HTMLElement;
        const rect = target.getBoundingClientRect();
        this.host.tooltipService.show({
            coordinates: [rect.left + rect.width / 2, rect.top],
            isTouchEvent: false,
            dataItems: [
                { displayName: label, value },
                { displayName: "Tip", value: "Selecteer deze waarde om andere visuals te filteren." }
            ],
            identities: []
        });
    }

    private showContextMenu(event: MouseEvent | KeyboardEvent, selectionId: powerbi.visuals.ISelectionId, dataRole: string): void {
        event.preventDefault();
        const target = event.currentTarget as HTMLElement;
        const rect = target.getBoundingClientRect();
        const mouseEvent = event as MouseEvent;
        const x = Number.isFinite(mouseEvent.clientX) && mouseEvent.clientX !== 0 ? mouseEvent.clientX : rect.left;
        const y = Number.isFinite(mouseEvent.clientY) && mouseEvent.clientY !== 0 ? mouseEvent.clientY : rect.bottom;
        void this.selectionManager.showContextMenu(selectionId, { x, y }, dataRole);
    }

    private applyStyles(): void {
        const style = this.container.style;
        this.applyTextStyle(style, "label", this.formattingSettings.columnsCard.label);
        this.applyTextStyle(style, "value", this.formattingSettings.columnsCard.value);
        this.applyTextStyle(style, "title", this.formattingSettings.titleCard.textStyle);
        const lines = this.formattingSettings.linesCard;
        const padding = this.formattingSettings.paddingCard;
        const rows = this.formattingSettings.rowsCard;
        style.setProperty("--pi-horizontal-line", `${Math.max(0, lines.horizontalWidth.value)}px solid ${lines.horizontalColor.value.value}`);
        style.setProperty("--pi-vertical-line", `${Math.max(0, lines.verticalWidth.value)}px solid ${lines.verticalColor.value.value}`);
        style.setProperty("--pi-border", lines.borderVisible.value ? `${Math.max(0, lines.borderWidth.value)}px solid ${lines.borderColor.value.value}` : "none");
        style.setProperty("--pi-radius", `${Math.max(0, lines.cornerRadius.value)}px`);
        style.setProperty("--pi-container-padding-top", `${Math.max(0, padding.topPadding.value)}px`);
        style.setProperty("--pi-container-padding-bottom", `${Math.max(0, padding.bottomPadding.value)}px`);
        const horizontalContainerPadding = Math.max(0, padding.leftPadding.value);
        const verticalCellPadding = Math.max(0, padding.verticalPadding.value);
        style.setProperty("--pi-container-padding-left", `${horizontalContainerPadding}px`);
        style.setProperty("--pi-container-padding-right", `${horizontalContainerPadding}px`);
        style.setProperty("--pi-horizontal-padding", `${Math.max(0, padding.horizontalPadding.value)}px`);
        style.setProperty("--pi-vertical-padding", `${verticalCellPadding}px`);
        style.setProperty("--pi-row-height", `${Math.max(1, rows.rowHeight.value)}px`);
    }

    private applyTextStyle(style: CSSStyleDeclaration, prefix: string, settings: TextStyleSettings): void {
        style.setProperty(`--pi-${prefix}-font-family`, settings.fontFamily.value);
        style.setProperty(`--pi-${prefix}-font-size`, `${settings.fontSize.value}px`);
        style.setProperty(`--pi-${prefix}-font-weight`, settings.bold.value ? "700" : "400");
        style.setProperty(`--pi-${prefix}-font-style`, settings.italic.value ? "italic" : "normal");
        style.setProperty(`--pi-${prefix}-decoration`, settings.underline.value ? "underline" : "none");
        style.setProperty(`--pi-${prefix}-align`, settings.alignment.value);
        style.setProperty(`--pi-${prefix}-color`, settings.color.value.value);
        style.setProperty(`--pi-${prefix}-background`, settings.backgroundColor.value.value);
    }

    private renderEmpty(message: string): void {
        const empty = document.createElement("div");
        empty.className = "projectinfo-empty";
        empty.textContent = message;
        this.container.appendChild(empty);
    }
}