const { Router } = require("express");
const router = Router();
const {
  generateEcomPickingListPdf,
  generateEcomBatchPdf,
  generateEcomDispatchPdf,
  generateEcomCountSheet,
  generateInboundPdf,
  generateOutboundPdf,
  generateLoadPlanningPdf,
} = require("../controllers/ecommerce.controller.js");
router.post("/picklist/pdf", generateEcomPickingListPdf);
router.post("/batch/pdf", generateEcomBatchPdf);
router.post("/dispatch/pdf", generateEcomDispatchPdf);
router.post("/inventory/pdf", generateEcomCountSheet);
router.post("/inbound/pdf", generateInboundPdf);
router.post("/outbound/pdf", generateOutboundPdf);
router.post("/load-planning/pdf", generateLoadPlanningPdf);

module.exports = router;
