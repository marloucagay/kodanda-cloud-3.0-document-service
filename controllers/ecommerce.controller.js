const {
  generateEcomPickingListPdfBuffer,
  generateEcomBatchPdfBuffer,
  generateEcomDispatchPdfBuffer,
  generateEcomCountSheetPdfBuffer,
  generateEcomInboundPdfBuffer,
  generateEcomOutboundPdfBuffer,
  generateEcomOrderProcessPdfBuffer,
  generateEcomLoadPlanningPdfBuffer,
} = require("../services/ecommerce.service.js");
const { money, safeText, dateFormat } = require("../utils/format.js");
const { ensureDataUriLogo } = require("../utils/logoUri.js");

const PICKLIST_MIN_ROWS = 20;
const BATCH_PICKLIST_MIN_ROWS = 15;
const COUNT_SHEET_MIN_ROWS = 0;
const INBOUND_MIN_ROWS = 15;
const OUTBOUND_MIN_ROWS = 10;
const LOAD_PLANNING_MIN_ROWS = 15;

const EMPTY_ROW = Object.freeze({
  rowNo: "",
  itemCode: "",
  itemName: "",
  quantity: "",
  expirationDate: "",
  condition: "",
  location: "",
});

const EMPTY_COUNT_ROW = Object.freeze({
  lineNo: "",
  batchLotNo: "",
  availableQuantity: "",
  allocatedQuantity: "",
  totalQuantity: "",
});

const EMPTY_INBOUND_ROW = Object.freeze({
  lineNo: "",
  mDLIProductCode: "",
  clientProductCode: "",
  itemDescription: "",
  widthCm: "",
  heightCm: "",
  lengthCm: "",
  netWeightKG: "",
  quantity: "",
  uOM: "",
  production: "",
  expiration: "",
  batchLotNo: "",
  storageType: "",
  status: "",
  remarks: "",
});

const EMPTY_OUTBOUND_ROW = Object.freeze({
  isFirst: true,
  rowSpan: 1,
  lineNo: "",
  mDLIProductCode: "",
  clientProductCode: "",
  itemDescription: "",
  widthCm: "",
  heightCm: "",
  lengthCm: "",
  netWeightKG: "",
  quantity: "",
  pickedQuantity: "",
  uOM: "",
  production: "",
  expiration: "",
  batchLotNo: "",
  storageType: "",
  status: "",
  remarks: "",
});

const EMPTY_LOAD_PLANNING_ROW = Object.freeze({
  isFirst: true,
  rowSpan: 1,
  lineNo: "",
  referenceNo: "",
  clientName: "",
  deliverySite: "",
  pickUpSite: "",
  itemDescription: "",
  quantity: "",
  remarks: "",
});

const dateOnly = (v) => safeText(v).split(" ").slice(0, 3).join(" ");
const dash = (v) => safeText(v) || "-";

// Shared: numbers the items and pads with blank rows up to minRows
function buildItemRows(items, minRows) {
  const list = Array.isArray(items) ? items : [];

  const rows = list.map((item, index) => ({ ...item, rowNo: index + 1 }));
  const blanks = Array.from(
    { length: Math.max(0, minRows - rows.length) },
    () => ({ ...EMPTY_ROW }),
  );

  return [...rows, ...blanks];
}

const sumQuantity = (items) =>
  (Array.isArray(items) ? items : []).reduce(
    (sum, item) => sum + (parseFloat(item.quantity) || 0),
    0,
  );

const toNum = (v) => parseFloat(v) || 0;

// Single picklist/ picklist by order
function buildPicklistViewModel(pickingList) {
  return {
    ...pickingList,
    pickingListsItems: buildItemRows(
      pickingList.picklistByOrder,
      PICKLIST_MIN_ROWS,
    ),
    consigneeName: safeText(pickingList.consigneeName) || "-",
    orderDate: dateFormat(pickingList.orderDate) || "-",
    siNumber: safeText(pickingList.sI) || "-",
    orderNumber: safeText(pickingList.oRDER) || "-",
    dateTimeProcessed: safeText(pickingList.dateTimeProcessed) || "-",
    deliveryAddress: safeText(pickingList.deliveryAddress) || "-",
    totalQuantity: sumQuantity(pickingList.picklistByOrder),
  };
}

// Batch picklist
function buildBatchViewModel(batchPicklist) {
  return {
    ...batchPicklist,
    pickingListsItems: buildItemRows(
      batchPicklist.batchPicklist,
      BATCH_PICKLIST_MIN_ROWS,
    ),
    batchNo: safeText(batchPicklist.batchNo) || "-",
    dateGenerated: safeText(batchPicklist.dateGenerated) || "-",
    totalQuantity: sumQuantity(batchPicklist.batchPicklist),
  };
}

// Dispatch
function buildDispatchViewModel(dispatch) {
  const items = Array.isArray(dispatch.batchPicklist)
    ? dispatch.batchPicklist
    : [];

  return {
    ...dispatch,
    pickingListsItems: items.map((item) => ({
      ...item,
      batchingCode: safeText(item.batchingCode) || "-",
      expirationDate: safeText(item.expirationDate) || "NO EXPIRY",
      staging: safeText(item.staging) || "-",
      location: safeText(item.location) || "-",
    })),
    dispatchNo: safeText(dispatch.dispatchNo) || "-",
    dateDispatch: safeText(dispatch.dateDispatch) || "-",
    plateNo: safeText(dispatch.plateNo) || "-",
    typeOfVehicle: safeText(dispatch.typeOfVehicle) || "-",
    driver: safeText(dispatch.driver) || "-",
    helper: safeText(dispatch.helper) || "-",
    preparedBy: safeText(dispatch.ownerName) || "-",
    totalQuantity: sumQuantity(items),
  };
}

// Inventory count sheet
function buildCountSheetViewModel(inventory) {
  const stocks = Array.isArray(inventory.stocks) ? inventory.stocks : [];

  const rows = stocks.map((stock, index) => ({
    lineNo: index + 1,
    batchLotNo: stock.batchLotNo,
    availableQuantity: toNum(stock.availableQuantity),
    allocatedQuantity: toNum(stock.allocatedQuantity),
    totalQuantity: toNum(stock.totalQuantity),
  }));

  const blanks = Array.from(
    { length: Math.max(0, COUNT_SHEET_MIN_ROWS - rows.length) },
    () => ({ ...EMPTY_COUNT_ROW }),
  );

  return {
    ...inventory,
    mDLIProductCode: safeText(inventory.mDLIProductCode) || "-",
    clientProductCode: safeText(inventory.clientProductCode) || "-",
    itemDescription: safeText(inventory.itemDescription) || "-",
    uOM: safeText(inventory.uOM) || "-",
    productGroup: safeText(inventory.productGroup) || "-",
    storageType: safeText(inventory.storageType) || "-",
    countItems: [...rows, ...blanks],
    totalSystemQty: stocks.reduce((sum, s) => sum + toNum(s.totalQuantity), 0),
  };
}

// Inbound
function buildInboundViewModel(inbound) {
  const childItems = Array.isArray(inbound.childItems)
    ? inbound.childItems
    : [];

  // chunk keep their original order.
  const sortedItems = [...childItems].sort(
    (a, b) => (Number(a.chunkNo) || 0) - (Number(b.chunkNo) || 0),
  );

  const rows = sortedItems.map((item, index) => ({
    lineNo: index + 1,
    mDLIProductCode: safeText(item.mDLIProductCode) || "-",
    clientProductCode: safeText(item.clientProductCode) || "-",
    itemDescription: safeText(item.itemDescription) || "-",
    widthCm: safeText(item.widthCm) || "-",
    heightCm: safeText(item.heightCm) || "-",
    lengthCm: safeText(item.lengthCm) || "-",
    netWeightKG: safeText(item.netWeightKG) || "-",
    quantity: toNum(item.quantity),
    uOM: safeText(item.uOM) || "-",
    production: safeText(item.production) || "-",
    expiration: safeText(item.expiration) || "NO EXPIRY",
    batchLotNo: safeText(item.batchLotNo) || "-",
    storageType: safeText(item.storageType) || "-",
    status: safeText(item.status) || "-",
    remarks: safeText(item.remarks) || "-",
  }));

  const blanks = Array.from(
    { length: Math.max(0, INBOUND_MIN_ROWS - rows.length) },
    () => ({ ...EMPTY_INBOUND_ROW }),
  );

  return {
    ...inbound,
    clientName: safeText(inbound.clientName) || "-",
    dateCreated: dateOnly(inbound.dateCreated) || "-",
    inboundReferenceNo: safeText(inbound.inboundReferenceNo) || "-",
    dateReceived: safeText(inbound.dateReceived) || "-",
    supplier: safeText(inbound.supplier) || "-",
    trucking: safeText(inbound.trucking) || "-",
    plateNo: safeText(inbound.plateNo) || "-",
    containerNo: safeText(inbound.containerNo) || "-",
    driverName: safeText(inbound.driverName) || "-",
    transactionItems: [...rows, ...blanks],
    totalQuantity: rows.reduce((sum, r) => sum + r.quantity, 0),
  };
}

// Outbound / Order Process
function buildOutboundViewModel(outbound) {
  const childItems = Array.isArray(outbound.childItems)
    ? outbound.childItems
    : [];

  const isOrderProcess = outbound.slug === "order-process";
  const hasPicks = !isOrderProcess;

  // chunk order first original order within a chunk.
  const sortedItems = [...childItems].sort(
    (a, b) => (Number(a.chunkNo) || 0) - (Number(b.chunkNo) || 0),
  );

  const rows = [];

  sortedItems.forEach((item, index) => {
    const itemFields = {
      lineNo: index + 1,
      mDLIProductCode: dash(item.mDLIProductCode),
      clientProductCode: dash(item.clientProductCode),
      itemDescription: dash(item.itemDescription),
      widthCm: dash(item.widthCm),
      heightCm: dash(item.heightCm),
      lengthCm: dash(item.lengthCm),
      netWeightKG: dash(item.netWeightKG),
      quantity: toNum(item.quantity),
      uOM: dash(item.uOM),
      storageType: dash(item.storageType),
      remarks: dash(item.remarks),
    };

    if (!hasPicks) {
      rows.push({ ...EMPTY_OUTBOUND_ROW, ...itemFields });
      return;
    }

    const picks = Array.isArray(item.picks) ? item.picks : [];

    if (picks.length === 0) {
      rows.push({
        ...EMPTY_OUTBOUND_ROW,
        ...itemFields,
        pickedQuantity: 0,
        production: "-",
        expiration: "-",
        batchLotNo: "-",
        status: "-",
      });
      return;
    }

    picks.forEach((pick, pickIndex) => {
      const isFirst = pickIndex === 0;

      rows.push({
        ...EMPTY_OUTBOUND_ROW,
        ...(isFirst ? itemFields : {}),
        isFirst,
        rowSpan: picks.length,
        pickedQuantity: toNum(pick.pickedQuantity),
        production: dash(pick.production),
        expiration: safeText(pick.expiration) || "NO EXPIRY",
        batchLotNo: dash(pick.batchLotNo),
        status: dash(pick.status),
      });
    });
  });

  const blanks = Array.from(
    { length: Math.max(0, OUTBOUND_MIN_ROWS - rows.length) },
    () => ({ ...EMPTY_OUTBOUND_ROW }),
  );

  const sites = outbound.deliveryInformation || {};
  const pickUp = sites.pickUpSite || {};
  const delivery = sites.deliverySite || {};

  return {
    ...outbound,
    hasPicks,
    clientName: dash(outbound.clientName),
    dateCreated: dateOnly(outbound.dateCreated) || "-",
    outboundReferenceNo: dash(outbound.outboundReferenceNo),
    dateProcessed: dash(outbound.dateProcessed),
    orderNo: dash(outbound.orderNo),
    salesInvoiceNo: dash(outbound.salesInvoiceNo),
    batchNo: dash(outbound.batchNo),
    batchDescription: dash(outbound.batchDescription),
    pickUpSite: {
      name: dash(pickUp.pickUpSite),
      address: dash(pickUp.address),
      contactPerson: dash(pickUp.contactPerson),
      contactNo: dash(pickUp.contactNo),
    },
    deliverySite: {
      name: dash(delivery.deliverySite),
      address: dash(delivery.address),
      contactPerson: dash(delivery.contactPerson),
      contactNo: dash(delivery.contactNo),
    },
    transactionItems: [...rows, ...blanks],
    // required total counts each item once picked total sums every pick
    totalRequiredQty: sortedItems.reduce((s, i) => s + toNum(i.quantity), 0),
    totalPickedQty: rows.reduce(
      (s, r) => s + (Number(r.pickedQuantity) || 0),
      0,
    ),
  };
}

// Load planning
function buildLoadPlanningViewModel(loadPlanning) {
  const childItems = Array.isArray(loadPlanning.childItems)
    ? loadPlanning.childItems
    : [];

  // Stable sort: chunk order first, original order within a chunk
  const sortedItems = [...childItems].sort(
    (a, b) => (Number(a.chunkNo) || 0) - (Number(b.chunkNo) || 0),
  );

  const rows = [];
  let totalQuantity = 0;

  sortedItems.forEach((item, index) => {
    const lines = Array.isArray(item.lines) ? item.lines : [];

    const itemFields = {
      lineNo: index + 1,
      referenceNo: dash(item.referenceNo),
      clientName: dash(item.clientName),
      deliverySite: dash(item.deliverySite),
      pickUpSite: dash(item.pickUpSite),
    };

    // Item with no lines
    if (lines.length === 0) {
      rows.push({
        ...EMPTY_LOAD_PLANNING_ROW,
        ...itemFields,
        itemDescription: "-",
        quantity: toNum(item.quantity),
        remarks: "-",
      });
      totalQuantity += toNum(item.quantity);
      return;
    }

    lines.forEach((line, lineIndex) => {
      const isFirst = lineIndex === 0;

      rows.push({
        ...EMPTY_LOAD_PLANNING_ROW,
        ...(isFirst ? itemFields : {}),
        isFirst,
        rowSpan: lines.length,
        itemDescription: dash(line.itemDescription),
        quantity: toNum(line.quantity),
        remarks: dash(line.remarks),
      });
      totalQuantity += toNum(line.quantity);
    });
  });

  const blanks = Array.from(
    { length: Math.max(0, LOAD_PLANNING_MIN_ROWS - rows.length) },
    () => ({ ...EMPTY_LOAD_PLANNING_ROW }),
  );

  return {
    ...loadPlanning,
    loadPlanningNo: dash(loadPlanning.loadPlanningNo),
    dateDispatch: dash(loadPlanning.dateDispatch),
    plateNo: dash(loadPlanning.plateNo),
    typeOfVehicle: dash(loadPlanning.typeOfVehicle),
    driver: dash(loadPlanning.driver),
    helper: dash(loadPlanning.helper),
    transactionItems: [...rows, ...blanks],
    totalQuantity,
  };
}

/**
 * POST /api/ecommerce/picklist/pdf
 * Body: picking list object
 */
async function generateEcomPickingListPdf(req, res) {
  try {
    const pickingList = req.body;
    // Minimal validation
    if (!pickingList || typeof pickingList !== "object") {
      return res.status(400).json({ message: "Invalid picking list payload" });
    }

    const vm = buildPicklistViewModel(pickingList);
    vm.logoSrcDataUri = await ensureDataUriLogo(vm.logoSrc);
    // vm.isDraft = String(vm.status || "").toLowerCase() === "draft";

    const pdfBuffer = await generateEcomPickingListPdfBuffer(vm);

    const fileName = `${vm.ecomPickListNo}.pdf`;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${fileName}"`);
    res.status(200).send(pdfBuffer);
  } catch (err) {
    console.error("generateEcomPickingListPdf error:", err);
    // #region agent log
    console.error(
      "[DEBUG-73b8e7]",
      JSON.stringify({
        sessionId: "73b8e7",
        location: "pickingList.controller.js:generateEcomPickingListPdf:catch",
        message: "controller caught picking list pdf error",
        data: {
          errorMessage: err?.message || String(err),
          errorName: err?.name,
        },
        timestamp: Date.now(),
        hypothesisId: "A,C,D",
        runId: process.env.DEBUG_RUN_ID || "pre-fix",
      }),
    );
    fetch("http://127.0.0.1:7618/ingest/71039342-14db-438f-8e6a-22bc8642d8d7", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Debug-Session-Id": "73b8e7",
      },
      body: JSON.stringify({
        sessionId: "73b8e7",
        location: "pickingList.controller.js:generateEcomPickingListPdf:catch",
        message: "controller caught picking list pdf error",
        data: {
          errorMessage: err?.message || String(err),
          errorName: err?.name,
        },
        timestamp: Date.now(),
        hypothesisId: "A,C,D",
        runId: process.env.DEBUG_RUN_ID || "pre-fix",
      }),
    }).catch(() => {});
    // #endregion
    res.status(500).json({ message: "Failed to generate picking list PDF" });
  }
}

async function generateEcomBatchPdf(req, res) {
  try {
    const batchPicklist = req.body;
    // Minimal validation
    if (!batchPicklist || typeof batchPicklist !== "object") {
      return res.status(400).json({ message: "Invalid picking list payload" });
    }

    const vm = buildBatchViewModel(batchPicklist);
    vm.logoSrcDataUri = await ensureDataUriLogo(vm.logoSrc);
    // vm.isDraft = String(vm.status || "").toLowerCase() === "draft";

    const pdfBuffer = await generateEcomBatchPdfBuffer(vm);

    res.setHeader("Content-Type", "application/pdf");
    res.status(200).send(pdfBuffer);
  } catch (err) {
    console.error("generateEcomBatchPdf error:", err);
    // #region agent log
    console.error(
      "[DEBUG-73b8e7]",
      JSON.stringify({
        sessionId: "73b8e7",
        location: "pickingList.controller.js:generateEcomBatchPdf:catch",
        message: "controller caught batch pdf error",
        data: {
          errorMessage: err?.message || String(err),
          errorName: err?.name,
        },
        timestamp: Date.now(),
        hypothesisId: "A,C,D",
        runId: process.env.DEBUG_RUN_ID || "pre-fix",
      }),
    );
    fetch("http://127.0.0.1:7618/ingest/71039342-14db-438f-8e6a-22bc8642d8d7", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Debug-Session-Id": "73b8e7",
      },
      body: JSON.stringify({
        sessionId: "73b8e7",
        location: "pickingList.controller.js:generateEcomBatchPdf:catch",
        message: "controller caught batch pdf error",
        data: {
          errorMessage: err?.message || String(err),
          errorName: err?.name,
        },
        timestamp: Date.now(),
        hypothesisId: "A,C,D",
        runId: process.env.DEBUG_RUN_ID || "pre-fix",
      }),
    }).catch(() => {});
    // #endregion
    res.status(500).json({ message: "Failed to generate batch picklist PDF" });
  }
}

async function generateEcomDispatchPdf(req, res) {
  try {
    const dispatchInfo = req.body;
    // Minimal validation
    if (!dispatchInfo || typeof dispatchInfo !== "object") {
      return res.status(400).json({ message: "Invalid dispatch info payload" });
    }

    const vm = buildDispatchViewModel(dispatchInfo);
    vm.logoSrcDataUri = await ensureDataUriLogo(vm.logoSrc);
    // vm.isDraft = String(vm.status || "").toLowerCase() === "draft";

    const pdfBuffer = await generateEcomDispatchPdfBuffer(vm);

    res.setHeader("Content-Type", "application/pdf");
    res.status(200).send(pdfBuffer);
  } catch (err) {
    console.error("generateEcomDispatchPdf error:", err);
    // #region agent log
    console.error(
      "[DEBUG-73b8e7]",
      JSON.stringify({
        sessionId: "73b8e7",
        location: "pickingList.controller.js:generateEcomDispatchPdf:catch",
        message: "controller caught dispatch pdf error",
        data: {
          errorMessage: err?.message || String(err),
          errorName: err?.name,
        },
        timestamp: Date.now(),
        hypothesisId: "A,C,D",
        runId: process.env.DEBUG_RUN_ID || "pre-fix",
      }),
    );
    fetch("http://127.0.0.1:7618/ingest/71039342-14db-438f-8e6a-22bc8642d8d7", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Debug-Session-Id": "73b8e7",
      },
      body: JSON.stringify({
        sessionId: "73b8e7",
        location: "pickingList.controller.js:generateEcomDispatchPdf:catch",
        message: "controller caught dispatch pdf error",
        data: {
          errorMessage: err?.message || String(err),
          errorName: err?.name,
        },
        timestamp: Date.now(),
        hypothesisId: "A,C,D",
        runId: process.env.DEBUG_RUN_ID || "pre-fix",
      }),
    }).catch(() => {});
    // #endregion
    res
      .status(500)
      .json({ message: "Failed to generate ecommerce dispatch PDF" });
  }
}

async function generateEcomCountSheet(req, res) {
  try {
    const inventoryInfo = req.body;
    // Minimal validation
    if (!inventoryInfo || typeof inventoryInfo !== "object") {
      return res
        .status(400)
        .json({ message: "Invalid inventory info payload" });
    }

    const vm = buildCountSheetViewModel(inventoryInfo);
    vm.logoSrcDataUri = await ensureDataUriLogo(vm.logoSrc);

    const pdfBuffer = await generateEcomCountSheetPdfBuffer(vm);

    const fileName = `count-sheet-${vm.mDLIProductCode}.pdf`;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${fileName}"`);
    res.status(200).send(pdfBuffer);
  } catch (err) {
    console.error("generateEcomCountSheet error:", err);
    // #region agent log
    console.error(
      "[DEBUG-73b8e7]",
      JSON.stringify({
        sessionId: "73b8e7",
        location: "pickingList.controller.js:generateEcomCountSheet:catch",
        message: "controller caught count sheet pdf error",
        data: {
          errorMessage: err?.message || String(err),
          errorName: err?.name,
        },
        timestamp: Date.now(),
        hypothesisId: "A,C,D",
        runId: process.env.DEBUG_RUN_ID || "pre-fix",
      }),
    );
    fetch("http://127.0.0.1:7618/ingest/71039342-14db-438f-8e6a-22bc8642d8d7", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Debug-Session-Id": "73b8e7",
      },
      body: JSON.stringify({
        sessionId: "73b8e7",
        location: "pickingList.controller.js:generateEcomCountSheet:catch",
        message: "controller caught count sheet pdf error",
        data: {
          errorMessage: err?.message || String(err),
          errorName: err?.name,
        },
        timestamp: Date.now(),
        hypothesisId: "A,C,D",
        runId: process.env.DEBUG_RUN_ID || "pre-fix",
      }),
    }).catch(() => {});
    // #endregion
    res.status(500).json({
      message: "Failed to generate ecommerce inventory count sheet PDF",
    });
  }
}

async function generateInboundPdf(req, res) {
  try {
    const inboundInfo = req.body;
    if (!inboundInfo || typeof inboundInfo !== "object") {
      return res.status(400).json({ message: "Invalid inbound info payload" });
    }

    const vm = buildInboundViewModel(inboundInfo);
    vm.logoSrcDataUri = await ensureDataUriLogo(vm.logoSrc);

    const pdfBuffer = await generateEcomInboundPdfBuffer(vm);

    const fileName = `${vm.inboundReferenceNo}.pdf`;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${fileName}"`);
    res.status(200).send(pdfBuffer);
  } catch (err) {
    console.error("generateInboundPdf error:", err);
    res
      .status(500)
      .json({ message: "Failed to generate ecommerce inbound PDF" });
  }
}

async function generateOutboundPdf(req, res) {
  try {
    const outboundInfo = req.body;
    if (!outboundInfo || typeof outboundInfo !== "object") {
      return res.status(400).json({ message: "Invalid outbound info payload" });
    }

    const vm = buildOutboundViewModel(outboundInfo);
    vm.logoSrcDataUri = await ensureDataUriLogo(vm.logoSrc);

    // decides whcih table to render
    const generatePdf = vm.hasPicks
      ? generateEcomOutboundPdfBuffer
      : generateEcomOrderProcessPdfBuffer;

    const pdfBuffer = await generatePdf(vm);

    const fileName = `${vm.outboundReferenceNo}.pdf`;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${fileName}"`);
    res.status(200).send(pdfBuffer);
  } catch (err) {
    console.error("generateOutboundPdf error:", err);
    res
      .status(500)
      .json({ message: "Failed to generate ecommerce outbound PDF" });
  }
}

async function generateLoadPlanningPdf(req, res) {
  try {
    const loadPlanningInfo = req.body;
    if (!loadPlanningInfo || typeof loadPlanningInfo !== "object") {
      return res
        .status(400)
        .json({ message: "Invalid load planning info payload" });
    }

    const vm = buildLoadPlanningViewModel(loadPlanningInfo);
    vm.logoSrcDataUri = await ensureDataUriLogo(vm.logoSrc);

    const pdfBuffer = await generateEcomLoadPlanningPdfBuffer(vm);

    const fileName = `${vm.loadPlanningNo}.pdf`;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${fileName}"`);
    res.status(200).send(pdfBuffer);
  } catch (err) {
    console.error("generateLoadPlanningPdf error:", err);
    res.status(500).json({ message: "Failed to generate load planning PDF" });
  }
}

module.exports = {
  generateEcomPickingListPdf,
  generateEcomBatchPdf,
  generateEcomDispatchPdf,
  generateEcomCountSheet,
  generateInboundPdf,
  generateOutboundPdf,
  generateLoadPlanningPdf,
};
