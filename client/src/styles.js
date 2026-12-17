		//#region styles
		var CSS = [
			// Chart palette, declared once for both surfaces (see `SERIES` in
			// constants.js). The five theme state hues are real colours in both
			// schemes; the brand alias is deliberately absent — it is the neutral
			// text colour, and a series painted with it disappeared into the card.
			'.uq-page,.uq-side{--uq-series-0:var(--dsw-alias-state-success-primary);--uq-series-1:var(--dsw-alias-state-business-primary);--uq-series-2:var(--dsw-alias-state-warn-primary);--uq-series-3:var(--dsw-alias-state-done-primary);--uq-series-4:var(--dsw-alias-state-error-primary);--uq-series-5:color-mix(in oklab,var(--dsw-alias-state-success-primary) 60%,var(--dsw-alias-state-business-primary));--uq-series-6:color-mix(in oklab,var(--dsw-alias-state-warn-primary) 55%,var(--dsw-alias-state-done-primary));--uq-series-7:color-mix(in oklab,var(--dsw-alias-label-secondary) 70%,transparent);--uq-heat-hue:var(--dsw-alias-state-business-primary)}',
			// The sidebar footer is a host-owned, nowrap flex row. This entry asks
			// for its own share of that row and truncates its own label; it never
			// writes to the parent's layout — the parent is not this plugin's DOM.
			// Sized to the host's own panel row: 36px min height, 14px text, 22px
			// line box, 6px gap and a 3px transparent inline border for the hover
			// paint inset. Those numbers are this plugin's own; the sidebar bundle's
			// private custom properties are not a contract.
			'.uq-side{flex:1 1 auto;min-width:0;display:flex;margin:0}',
			// One row-button contract for every clickable row on both pages: the
			// sidebar entry and the price page's model list differ only in how they
			// place their two lines, never in hover, focus or radius.
			'.uq-rowBtn{display:flex;width:100%;box-sizing:border-box;margin:0;border:0;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;text-align:left;cursor:pointer;min-width:0;border-radius:var(--dsw-radius-sm,8px)}',
			'.uq-rowBtn:hover{background-color:var(--dsw-alias-interactive-bg-hover)}',
			'.uq-rowBtn:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px}',
			'.uq-sideBtn{flex:1 1 auto;min-width:0;display:flex;align-items:center;gap:6px;min-height:36px;padding:7px 9px;border-inline:3px solid transparent;background:padding-box;font-size:14px;line-height:22px}',
			'.uq-sideIcon{display:inline-flex;flex:0 0 auto;color:var(--dsw-alias-label-secondary)}',
			'.uq-sideLabel{flex:0 1 auto;min-width:0;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
			'.uq-sideValue{flex:0 0 auto;margin-left:auto;font-size:12px;line-height:22px;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary);max-width:52%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
			'.uq-sideValue[data-money="1"]{color:var(--dsw-alias-label-primary);font-weight:600}',
			'.uq-sideRail{flex:0 0 auto;width:36px;height:36px;margin:0 auto}',
			'.uq-sideRail .uq-sideBtn{justify-content:center;padding:0;gap:0}',
			'.uq-page{height:100%;overflow:auto;scrollbar-gutter:stable;container-type:inline-size;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary)}',
			'.uq-wrap{width:100%;max-width:1620px;margin:0 auto;padding:20px 32px 48px;display:flex;flex-direction:column;gap:12px;box-sizing:border-box}',
			'.uq-head{display:flex;align-items:flex-start;gap:12px;flex-wrap:wrap}',
			'.uq-headMain{flex:1 1 320px;min-width:0;display:flex;flex-direction:column;gap:3px}',
			'.uq-title{margin:0;font-size:17px;line-height:24px;font-weight:600;letter-spacing:.1px}',
			'.uq-sub{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}',
			'.uq-headActions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
			'.uq-toggle{display:inline-flex;align-items:center;gap:6px;flex-wrap:nowrap}',
			'.uq-btn{display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;padding:0 10px;border:0;border-radius:var(--dsw-radius-sm,8px);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:18px;cursor:pointer;box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsw-alias-border-l3)}',
			'.uq-btn:hover{background:var(--dsw-alias-interactive-bg-hover)}',
			'.uq-btn[disabled]{opacity:.5;cursor:default}',
			'.uq-btnPrimary{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base)}',
			'.uq-tabs{display:flex;gap:4px;padding:3px;border-radius:var(--dsw-radius-md,12px);background:var(--dsw-alias-bg-layer-1);border:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l2);align-self:flex-start}',
			'.uq-tab{height:26px;padding:0 12px;border:0;border-radius:var(--dsw-radius-sm,8px);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;cursor:pointer}',
			'.uq-tab[data-active="1"]{background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);box-shadow:0 1px 2px rgba(0,0,0,.12)}',
			'.uq-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}',
			'.uq-kpi{border:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);border-radius:var(--dsw-radius-lg,16px);padding:11px 12px;display:flex;flex-direction:column;gap:4px;min-width:0}',
			'.uq-kpiLabel{font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}',
			'.uq-kpiValue{font-size:19px;line-height:26px;font-weight:600;font-variant-numeric:tabular-nums;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
			'.uq-kpiValue[data-tone="muted"]{color:var(--dsw-alias-label-secondary);font-size:15px;font-weight:500}',
			'.uq-kpiHint{font-size:11px;line-height:15px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}',
			'.uq-card{border:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);border-radius:var(--dsw-radius-lg,16px);padding:12px 14px;display:flex;flex-direction:column;gap:9px;min-width:0;--uq-cols:minmax(0,1fr) minmax(64px,110px) 52px 62px 66px}',
			'.uq-cardHead{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}',
			'.uq-cardTitle{margin:0;font-size:13px;line-height:19px;font-weight:600}',
			'.uq-cardNote{margin:0;font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}',
			'.uq-cardAside{margin-left:auto;font-size:11px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}',
			'.uq-cardAside[data-tail="1"]{margin-left:0}',
			'.uq-cardActions{display:flex;align-items:center;flex:0 0 auto;margin-left:auto;align-self:center}',
			// The host strip bolds the selected item, so the whole control changes
			// width on every switch — the "button grows" twitch. The indicator
			// already marks the selection, so the weight stays put and the control
			// keeps its size. Scoped to the plugin's own page.
			'.uq-page [role="tab"],.uq-page [role="tab"][aria-selected="true"]{font-weight:400}',
			'.uq-order{flex:0 0 auto}',
			// Provider summary: its own card under the two tables. Seven equal tracks
			// with one gap, so every column sits the same distance from the next; the
			// header and rows are the shared table grid with that column template.
			'.uq-prov{display:flex;flex-direction:column;gap:0;--uq-cols:repeat(7,minmax(0,1fr))}',
			'.uq-pName{font-size:12px;line-height:17px;min-width:0}',
			'.uq-pNum{font-size:12px;line-height:17px;text-align:right;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
			'.uq-pNum[data-muted="1"]{color:var(--dsw-alias-label-secondary)}',
			'.uq-pager{display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:space-between;border-top:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l2);margin-top:auto;padding-top:8px;font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}',
			'.uq-pagerInfo{font-variant-numeric:tabular-nums}',
			'.uq-pagerCtl{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-left:auto}',
			'.uq-pagerLabel{white-space:nowrap}',
			'.uq-jump{width:52px;flex:0 0 auto}',
			'.uq-stack{display:flex;height:10px;border-radius:var(--dsw-radius-sm,8px);overflow:hidden;background:var(--dsw-alias-bg-layer-2);box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsw-alias-border-l2)}',
			'.uq-stackPart{height:100%;min-width:2px}',
			'.uq-legend{display:flex;gap:10px 14px;flex-wrap:wrap}',
			'.uq-legendItem{display:inline-flex;align-items:center;gap:5px;font-size:11px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;min-width:0}',
			'.uq-weekLegend{display:flex;gap:6px 16px;flex-wrap:wrap;margin-top:8px}',
			'.uq-legendSwatch{width:10px;height:10px;border-radius:2px;flex:0 0 auto}',
			'.uq-legendSwatchOff{background:var(--dsw-alias-bg-layer-2);box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsw-alias-border-l3)}',
			'.uq-legendValue{color:var(--dsw-alias-label-primary)}',
			'.uq-note{margin:0;font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}',
			'.uq-swatch{width:8px;height:8px;border-radius:2px;flex:0 0 auto}',
			'.uq-rows{display:flex;flex-direction:column}',
			// One table contract for every header and data row on the page: the
			// column template lives on the card, `--uq-cols`, so the model, session
			// and provider tables share spacing and only differ in that template.
			'.uq-tHead{display:grid;grid-template-columns:var(--uq-cols);gap:10px;align-items:center;padding:0 0 5px;font-size:10px;line-height:14px;color:var(--dsw-alias-label-secondary)}',
			'.uq-tHeadNum{text-align:right}',
			// A header cell may shrink and clip like a data cell, so the provider
			// card's seven tracks never push a label past the card edge.
			'.uq-tHead>*, .uq-tRow>*{min-width:0}',
			'.uq-tHead>span, .uq-tHead>*>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
			'.uq-tRow{display:grid;grid-template-columns:var(--uq-cols);gap:10px;align-items:center;padding:7px 0;border-top:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l2);min-width:0}',
			'.uq-tRow:first-child,.uq-rows>:first-child .uq-tRow{border-top:0}',
			'.uq-rowName{display:flex;flex-direction:column;gap:2px;min-width:0}',
			'.uq-nameLine{display:flex;align-items:center;gap:6px;min-width:0;overflow:hidden}',
			// Second line: the state tags, then the count/age text, which truncates.
			'.uq-metaLine{display:flex;align-items:center;gap:4px;min-width:0;overflow:hidden}',
			'.uq-rowMeta{font-size:11px;line-height:15px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;flex:0 1 auto}',
			'.uq-rowTitle{font-size:12px;line-height:17px;flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
			'.uq-break{font-size:10px;line-height:14px}',
			'.uq-rowNum{font-size:12px;line-height:17px;font-variant-numeric:tabular-nums;text-align:right;color:var(--dsw-alias-label-primary);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
			'.uq-rowNum[data-muted="1"]{color:var(--dsw-alias-label-secondary)}',
			'.uq-share{display:flex;align-items:center;gap:8px;min-width:0}',
			'.uq-sharePct{flex:0 0 auto;min-width:34px;text-align:right;font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}',
			'.uq-track{height:8px;border-radius:var(--dsw-radius-sm,8px);background:var(--dsw-alias-bg-layer-2);overflow:hidden;flex:1 1 auto;min-width:14px;box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsw-alias-border-l2)}',
			'.uq-trackFill{height:100%;border-radius:4px;background:var(--uq-series-0)}',
			// A session's share cell is the composition card's `StackedBar`, so it
			// only has to take the track's slot in the row.
			'.uq-share .uq-stack{flex:1 1 0;min-width:14px}',
			'.uq-list{display:flex;flex-direction:column;gap:0}',
			'.uq-item{padding:0}',
			// The row stays a plain grid so every column lands under its header; the
			// expand control is a host Button whose only own styling is the rotation.
			'.uq-itemToggle{height:auto;min-height:0;padding:0 2px;color:var(--dsw-alias-label-secondary);flex:0 0 auto}',
			'.uq-chevron{display:inline-flex;transform:rotate(-90deg);transition:transform .12s ease}',
			'.uq-chevron[data-open="1"]{transform:rotate(90deg)}',
			'.uq-list>:first-child .uq-tRow{border-top:0}',
			'.uq-subList{display:flex;flex-direction:column;gap:2px;padding:0 0 8px}',
			'.uq-subRow{display:grid;grid-template-columns:var(--uq-cols);gap:10px;align-items:center;padding:3px 0;font-size:11px;line-height:15px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}',
			// The child block keeps the parent's tracks — only the name cell is inset,
			// so its numbers sit in exactly the same columns as the row above.
			'.uq-subName{display:flex;flex-direction:column;gap:1px;min-width:0;padding-left:20px}',
			'.uq-subBreak{font-size:10px;line-height:13px;color:var(--dsw-alias-label-secondary)}',
			'.uq-subNum{text-align:right;color:var(--dsw-alias-label-primary);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
			// One width for both activity views. Height is what may change between
			// them — 24 hour columns or ~53 week columns, square cells — but the
			// block must not jump in width when the reader switches 周/月.
			'.uq-centerHeat{width:100%;max-width:2000px;margin-left:auto;margin-right:auto}',
			'.uq-centerWide{width:100%;max-width:2000px;margin-left:auto;margin-right:auto}',
			'.uq-chart{display:block;width:100%;height:auto;overflow:visible;margin-bottom:6px}',
			'.uq-chartWrap{position:relative}',
			'.uq-chartCursor{stroke:var(--dsw-alias-border-l4);stroke-width:1;stroke-dasharray:3 3}',
			'.uq-tipCard{position:absolute;top:6px;min-width:210px;max-width:320px;padding:8px 10px;border-radius:var(--dsw-radius-md,10px);border:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);box-shadow:0 8px 24px color-mix(in oklab, #000 24%, transparent);pointer-events:none;display:flex;flex-direction:column;gap:4px;z-index:3}',
			'.uq-tipHead{display:flex;justify-content:space-between;gap:12px;font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}',
			'.uq-tipSum{color:var(--dsw-alias-label-primary);font-weight:600}',
			'.uq-tipRow{display:grid;grid-template-columns:8px minmax(0,1fr) auto auto;gap:8px;align-items:center;font-size:11px;line-height:16px;color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums}',
			'.uq-tipDot{width:8px;height:8px;border-radius:2px}',
			'.uq-tipName{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary)}',
			'.uq-tipNum{color:var(--dsw-alias-label-primary)}',
			'.uq-tipEmpty{font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}',
			'.uq-chartGrid{stroke:var(--dsw-alias-border-l2);stroke-width:.5}',
			'.uq-chartAxis{fill:var(--dsw-alias-label-secondary);font-size:10px;font-variant-numeric:tabular-nums}',
			'.uq-chartLine{fill:none;stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round}',
			'.uq-chartDot{pointer-events:none}',
			'.uq-grid{display:grid;gap:4px;align-items:center;width:100%}',
			'.uq-gridCorner{font-size:9px;line-height:11px;color:var(--dsw-alias-label-secondary);text-align:center;overflow-wrap:anywhere}',
			'.uq-gridCol{font-size:10px;line-height:12px;color:var(--dsw-alias-label-secondary);white-space:nowrap;justify-self:start}',
			'.uq-gridRow{font-size:10px;line-height:12px;color:var(--dsw-alias-label-secondary);text-align:right;padding-right:3px}',
			'.uq-cell{min-width:0;border-radius:2px;background:var(--dsw-alias-bg-layer-2)}',
			// Every heat-map cell is a keyboard stop with its own accessible name, so
			// a value is reachable without hovering. The ring is what makes that
			// focus visible on a grid of coloured squares.
			'.uq-cell[tabindex]:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}',
			'.uq-cellSquare{aspect-ratio:1}',
			'.uq-gridBlank{aspect-ratio:1;min-width:0}',
			'.uq-pill,.uq-tag{display:inline-flex;align-items:center;padding:0 8px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);font-size:11px;color:var(--dsw-alias-label-secondary);white-space:nowrap}',
			'.uq-pill{gap:5px;height:20px;font-variant-numeric:tabular-nums}',
			'.uq-tag{height:18px;line-height:17px}',
			'.uq-input{min-width:0}',
			'.uq-input input{width:100%;min-width:0;border:0;outline:0;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;font-variant-numeric:tabular-nums}',
			'.uq-inputFallback{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 8px;border:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-md,12px);background:var(--dsw-alias-bg-layer-1);box-sizing:border-box;min-width:0}',
			'.uq-num{width:88px}',
			'.uq-numSmall{width:74px}',
			'.uq-time{width:84px}',
			'.uq-name{width:100%;min-width:120px}',
			'.uq-grid2{display:grid;grid-template-columns:minmax(min(180px,100%),232px) minmax(0,1fr);gap:14px;align-items:start}',
			// `min(430px,100%)` is what keeps the pair from overflowing a narrow
			// panel: below 430px of content the two cards stack instead of each
			// track staying 430px wide and spilling out of the page.
			'.uq-cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(430px,100%),1fr));gap:14px;align-items:stretch}',
			// The page is the query container, so the panel width — not the window
			// width — decides when the layout tightens.
			'@container (max-width:760px){.uq-wrap{padding:14px 16px 32px}}',
			'@container (max-width:560px){.uq-grid2{grid-template-columns:minmax(0,1fr)}}',
			'.uq-sideList{display:flex;flex-direction:column;gap:2px;max-height:420px;overflow:auto;padding-right:2px}',
			// The model list is a real list (one entry per model, keyboard reachable
			// through its buttons); only the browser's bullets and margins go away.
			'.uq-plainList{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:2px}',
			// Layout only: hover, focus and radius come from `.uq-rowBtn`, which the
			// host Button also draws, so this row behaves like every other button.
			// The doubled selector keeps the two-line shape against Button's own
			// fixed row height.
			'.uq-sideRow.uq-sideRow{flex-direction:column;align-items:flex-start;justify-content:flex-start;gap:1px;height:auto;min-height:0;padding:6px 8px}',
			'.uq-sideRow[data-active="1"]{background:var(--dsw-alias-bg-layer-2);box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsw-alias-border-l3)}',
			'.uq-sideRowName{display:flex;align-items:center;gap:6px;font-size:12px;line-height:17px;width:100%;min-width:0}',
			'.uq-sideRowModel{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1 1 auto;min-width:0}',
			'.uq-sideRowMeta{font-size:10px;line-height:14px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}',
			'.uq-dot{width:6px;height:6px;border-radius:50%;flex:0 0 auto;background:var(--dsw-alias-state-idle-primary)}',
			'.uq-dot[data-on="1"]{background:var(--dsw-alias-state-success-primary)}',
			'.uq-form{display:flex;flex-direction:column;gap:12px;min-width:0}',
			'.uq-field{display:flex;flex-direction:column;gap:5px;min-width:0}',
			'.uq-fieldLabel{font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}',
			'.uq-rateGrid{display:flex;gap:8px;flex-wrap:wrap}',
			'.uq-rateItem{display:flex;flex-direction:column;gap:3px}',
			'.uq-rateLabel{font-size:10px;line-height:14px;color:var(--dsw-alias-label-secondary)}',
			'.uq-periods{display:flex;flex-direction:column;gap:8px}',
			'.uq-period{border:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md,12px);padding:9px 10px;display:flex;flex-direction:column;gap:8px;background:var(--dsw-alias-bg-base)}',
			'.uq-period[data-invalid="1"]{border-color:var(--dsw-alias-state-error-primary)}',
			'.uq-periodTop{display:flex;gap:8px;align-items:center;flex-wrap:wrap}',
			'.uq-periodName{flex:1 1 160px;min-width:120px}',
			'.uq-daysPick{display:flex;gap:6px;flex-wrap:wrap;align-items:center}',
			'.uq-pill[data-active="1"]{background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base)}',
			'.uq-inline{display:flex;align-items:center;gap:6px;flex-wrap:wrap}',
			'.uq-hint{font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}',
			'.uq-error{font-size:11px;line-height:16px;color:var(--dsw-alias-state-error-primary)}',
			'.uq-page .uq-danger{color:var(--dsw-alias-state-error-primary)}',
			'.uq-warnRow{display:flex;gap:6px;align-items:center;font-size:11px;line-height:16px;color:var(--dsw-alias-state-warn-primary)}',
			'.uq-week{display:grid;gap:1px;font-size:10px;line-height:12px;grid-template-columns:34px repeat(24,minmax(0,1fr))}',
			'.uq-weekHead{color:var(--dsw-alias-label-secondary);text-align:center;font-variant-numeric:tabular-nums;padding-bottom:2px;font-size:9px}',
			'.uq-weekDay{color:var(--dsw-alias-label-secondary);display:flex;align-items:center;font-size:10px}',
			'.uq-week .uq-cell{height:15px}',
			'.uq-overflow{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
			'.uq-split{display:flex;gap:10px;align-items:center;flex-wrap:wrap}',
			// One row that keeps its shape whatever the editor below does: the strip
			// keeps its intrinsic width, the trailing action is pinned to the right
			// edge, and the row is as tall as the strip so hiding that action cannot
			// move anything. It still wraps, but only on a panel too narrow to hold
			// both — and the action stays right-aligned on its own line.
			'.uq-toolbar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;min-height:42px}',
			'.uq-toolbarMain{flex:0 1 auto;min-width:0}',
			'.uq-toolbarEnd{margin-left:auto;flex:0 0 auto}',
			'.uq-grow{flex:1 1 auto;min-width:0}',
			'.uq-empty{border:var(--dsh-hairline-width,.5px) dashed var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-md,12px);padding:18px;text-align:center;color:var(--dsw-alias-label-secondary);font-size:12px}',
			'.uq-loading{display:flex;flex-direction:column;gap:6px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}',
			'.uq-shimmer{opacity:.85}',
		].join('');

		/** Install the stylesheet; returns its remover. */
		function installStyles() {
			try {
				if (typeof document === 'undefined' || document === null) return function () {};
				var tag = document.createElement('style');
				tag.setAttribute('data-usage-quota', '');
				tag.textContent = CSS;
				document.head.appendChild(tag);
				return function () {
					try {
						tag.remove();
					} catch (error) {
						// already detached
					}
				};
			} catch (error) {
				return function () {};
			}
		}
		//#endregion

