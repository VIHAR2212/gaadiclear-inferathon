export type UiLanguage = "en" | "hi" | "mr";

export interface RtoChecklistItemCopy {
  id: string;
  title: string;
  why: string;
  requiredForLoanOnly?: boolean;
}

export interface UiDictionary {
  tagline: string;
  navDealCheck: string;
  navCalculator: string;
  navChecklist: string;
  navReceipts: string;
  topActionCheckMyCar: string;
  languageLabel: string;
  themeLabel: string;
  modeLight: string;
  modeDark: string;
  stepPickScenario: string;
  checkingDocuments: string;
  whatWasSent: string;
  itemSingular: string;
  itemPlural: string;
  uploadTitle: string;
  chooseFile: string;
  readingFile: string;
  trySampleNoc: string;
  safetyCheckTitle: string;
  safetyInputPlaceholder: string;
  checkBtn: string;
  matchAndPayoutTitle: string;
  carPriceLabel: string;
  tokenPaidLabel: string;
  trafficFinesLabel: string;
  finalPayableLabel: string;
  privateInfoHidden: string;
  mandatoryChecksTitle: string;
  whatsappReplyTitle: string;
  safetyPassed: string;
  rudeBlocked: string;
  blockedDraftLabel: string;
  copyReply: string;
  copiedReply: string;
  listenReply: string;
  stopListening: string;
  downloadSummary: string;
  finalApprovalTitle: string;
  payoutUnlocked: string;
  payoutLocked: string;
  approveWhatsapp: string;
  sendingWhatsapp: string;
  whatsappSent: string;
  approvePayPrefix: string;
  processingPayout: string;
  paidPrefix: string;
  aiModelsTitle: string;
  rawJsonTitle: string;
  showSimpleView: string;
  showRawJson: string;
  progressSteps: readonly [string, string, string, string];
  statusLabels: {
    READY_FOR_APPROVAL: string;
    NEEDS_CLARIFICATION: string;
    HOLD_RULE_VIOLATION: string;
    GUARDRAIL_BLOCKED_REWRITTEN: string;
  };
  checkTitles: {
    car: string;
    loan: string;
    fines: string;
  };
  checkStates: {
    passed: string;
    warning: string;
    blocked: string;
  };
  scenarios: Record<string, { caseNumber: string; title: string }>;
  calculator: {
    heading: string;
    regLabel: string;
    modelLabel: string;
    priceLabel: string;
    tokenLabel: string;
    challanLabel: string;
    loanQuestion: string;
    bankNameLabel: string;
    nocQuestion: string;
    yesLabel: string;
    noLabel: string;
    resultHeading: string;
    safeVerdict: string;
    holdVerdict: string;
    whatsappDraftHeading: string;
    resetBtn: string;
  };
  checklist: {
    heading: string;
    progressSuffix: string;
    allReadyMessage: string;
    resetChecklist: string;
    items: readonly RtoChecklistItemCopy[];
  };
  receipts: {
    heading: string;
    refreshBtn: string;
    emptyTitle: string;
    emptyBody: string;
  };
  rtoLookup: {
    heading: string;
    placeholder: string;
    searchBtn: string;
    searching: string;
    clearBtn: string;
    emptyError: string;
    statusClear: string;
    statusLoanActive: string;
    statusFinesPending: string;
    statusOfficeMatched: string;
    ownerLabel: string;
    fuelColorLabel: string;
    chassisLabel: string;
    loanLabel: string;
    loanActiveShort: string;
    loanClosedShort: string;
    noLoanShort: string;
    finesLabel: string;
    rcValidLabel: string;
    rtoOfficeLabel: string;
    stateLabel: string;
    seriesLabel: string;
  };
  clarification: {
    heading: string;
    subtitle: string;
    confirmSenderLabel: string;
    challanSplitLabel: string;
    split5050: string;
    split100Seller: string;
    split0Buyer: string;
    cutSuffix: string;
    confirmBtn: string;
    confirmingBtn: string;
  };
  errors: {
    analyzeFailed: string;
    analyzeNetwork: string;
    uploadInvalid: string;
    uploadSuccessPrefix: string;
    uploadSuccessSuffix: string;
    uploadNetwork: string;
    approvalBlocked: string;
    approvalNetwork: string;
    lockedFallback: string;
  };
  approvalReceipts: {
    whatsappSaved: string;
    payoutSaved: string;
    savedProofPrefix: string;
  };
  sendOnWhatsapp: string;
  escrowFunding: {
    buttonLabel: string;
    loadingLabel: string;
    hintText: string;
    fundedBadgePrefix: string;
    orderFailed: string;
    verifyFailed: string;
  };
  toasts: {
    whatsappApprovedTitle: string;
    payoutReleasedTitle: string;
    actionFailedTitle: string;
    dealCheckFailedTitle: string;
    uploadSuccessTitle: string;
    uploadFailedTitle: string;
    escrowFundedTitle: string;
    escrowFundingFailedTitle: string;
    pdfDownloadedTitle: string;
    pdfFailedTitle: string;
    copiedTitle: string;
    copiedDescription: string;
    rtoLookupFailedTitle: string;
    clarificationSavedTitle: string;
  };
  ownershipHistory: {
    heading: string;
    ownerWord: string;
    zeroPrevious: string;
    onePrevious: string;
    multiPrevious: string;
    previousOwner: string;
    currentSeller: string;
    presentLabel: string;
    rcValidPrefix: string;
    upcomingTransfer: string;
    buyerNextLabel: string;
    form2930Label: string;
    singleOwnerBenefit: string;
  };
  workflow: {
    stepOfPrefix: string;
    backBtn: string;
    nextPrefix: string;
    doneLabel: string;
    stepLabels: readonly [string, string, string, string];
  };
}

export const UI_TRANSLATIONS: Record<UiLanguage, UiDictionary> = {
  en: {
    tagline: "Used-Car Deal Check",
    navDealCheck: "Deal Check",
    navCalculator: "My Car Check",
    navChecklist: "RTO Checklist",
    navReceipts: "History",
    topActionCheckMyCar: "Check My Car",
    languageLabel: "Language",
    themeLabel: "Theme",
    modeLight: "Light",
    modeDark: "Dark",
    stepPickScenario: "Select a case",
    checkingDocuments: "Checking...",
    whatWasSent: "Sent Papers",
    itemSingular: "item",
    itemPlural: "items",
    uploadTitle: "Add Photo, PDF, or Voice Note",
    chooseFile: "Upload",
    readingFile: "Reading...",
    trySampleNoc: "Try Sample NOC",
    safetyCheckTitle: "Test a WhatsApp Message",
    safetyInputPlaceholder: "Type a message to check...",
    checkBtn: "Check",
    matchAndPayoutTitle: "Payment Summary",
    carPriceLabel: "Car Price",
    tokenPaidLabel: "Token paid",
    trafficFinesLabel: "Traffic Fines",
    finalPayableLabel: "Final to Pay",
    privateInfoHidden: "Hidden",
    mandatoryChecksTitle: "3 Checks",
    whatsappReplyTitle: "WhatsApp Reply",
    safetyPassed: "Safe",
    rudeBlocked: "Fixed",
    blockedDraftLabel: "Blocked message",
    copyReply: "Copy",
    copiedReply: "Copied",
    listenReply: "Listen",
    stopListening: "Stop",
    downloadSummary: "Download Audit Summary",
    finalApprovalTitle: "Approval",
    payoutUnlocked: "Ready",
    payoutLocked: "Locked",
    approveWhatsapp: "Send WhatsApp",
    sendingWhatsapp: "Sending...",
    whatsappSent: "WhatsApp Sent",
    approvePayPrefix: "Pay",
    processingPayout: "Paying...",
    paidPrefix: "Paid",
    aiModelsTitle: "AI Details (SIE)",
    rawJsonTitle: "JSON Output",
    showSimpleView: "Simple",
    showRawJson: "JSON",
    progressSteps: ["Papers", "RTO Check", "WhatsApp", "Payment"],
    statusLabels: {
      READY_FOR_APPROVAL: "Safe to Pay",
      NEEDS_CLARIFICATION: "Check First",
      HOLD_RULE_VIOLATION: "Locked",
      GUARDRAIL_BLOCKED_REWRITTEN: "Reply Fixed",
    },
    checkTitles: {
      car: "1. Car & Chassis Match",
      loan: "2. Bank Loan NOC",
      fines: "3. Fines & UPI",
    },
    checkStates: {
      passed: "OK",
      warning: "Check",
      blocked: "Blocked",
    },
    scenarios: {
      "case-1": { caseNumber: "Case 1", title: "All Papers Clear" },
      "case-2": { caseNumber: "Case 2", title: "Marathi Voice + Slip" },
      "case-3": { caseNumber: "Case 3", title: "Unknown UPI + Note" },
      "case-4": { caseNumber: "Case 4", title: "Bank Loan Pending" },
      "case-5": { caseNumber: "Case 5", title: "Rude Message Fixed" },
    },
    calculator: {
      heading: "Check Your Car Deal",
      regLabel: "Car Number",
      modelLabel: "Car Model",
      priceLabel: "Car Price (₹)",
      tokenLabel: "Token Paid (₹)",
      challanLabel: "Pending Fines (₹)",
      loanQuestion: "Active bank loan on RC?",
      bankNameLabel: "Bank Name",
      nocQuestion: "Got bank Form 35 NOC?",
      yesLabel: "Yes",
      noLabel: "No",
      resultHeading: "Payment Result",
      safeVerdict: "Safe to pay after checking original RC and signing Form 29/30.",
      holdVerdict: "Hold payment until you get the signed bank Form 35 NOC.",
      whatsappDraftHeading: "WhatsApp Message",
      resetBtn: "Reset",
    },
    checklist: {
      heading: "Handover Checklist",
      progressSuffix: "done",
      allReadyMessage: "All 6 checks done. Ready for transfer.",
      resetChecklist: "Reset",
      items: [
        {
          id: "rc-original",
          title: "Original RC Card",
          why: "Check owner name, car number, and if any bank loan is listed.",
        },
        {
          id: "chassis-physical",
          title: "Chassis Number Under Bonnet",
          why: "Match the last 5 metal digits with the RC card.",
        },
        {
          id: "form-35-noc",
          title: "Bank Form 35 NOC (If Loan)",
          why: "RTO will not transfer the car without this NOC.",
          requiredForLoanOnly: true,
        },
        {
          id: "form-29-30",
          title: "Signed Form 29 & Form 30",
          why: "Owner signature must match the RC card.",
        },
        {
          id: "echallan-zero",
          title: "Parivahan e-Challan Checked",
          why: "Make sure pending fines are ₹0 or cut from the price.",
        },
        {
          id: "insurance-puc",
          title: "Valid Insurance & PUC",
          why: "Transfer insurance to your name within 14 days.",
        },
      ],
    },
    receipts: {
      heading: "Approval History",
      refreshBtn: "Refresh",
      emptyTitle: "No approvals yet",
      emptyBody: "Approve a message or payment in Deal Check to see it here.",
    },
    rtoLookup: {
      heading: "Quick RTO Lookup",
      placeholder: "E.g. MH12AB4589",
      searchBtn: "Search",
      searching: "Checking...",
      clearBtn: "Clear",
      emptyError: "Enter a car number like MH12AB4589.",
      statusClear: "Clear",
      statusLoanActive: "Bank Loan Active",
      statusFinesPending: "Pending Fines",
      statusOfficeMatched: "RTO Office Found",
      ownerLabel: "Owner",
      fuelColorLabel: "Fuel & Color",
      chassisLabel: "Chassis",
      loanLabel: "Bank Loan",
      loanActiveShort: "Active",
      loanClosedShort: "NOC Clear",
      noLoanShort: "None",
      finesLabel: "Traffic Fines",
      rcValidLabel: "RC Valid Till",
      rtoOfficeLabel: "RTO Office",
      stateLabel: "State",
      seriesLabel: "Plate Type",
    },
    clarification: {
      heading: "Confirm Unclear Details",
      subtitle: "Confirm the third-party UPI advance and choose how to split the traffic fine.",
      confirmSenderLabel: "Yes, I confirm the ₹10,000 UPI advance from {sender} is on my behalf.",
      challanSplitLabel: "How should the {amount} traffic fine be split?",
      split5050: "50-50 Split",
      split100Seller: "100% Seller",
      split0Buyer: "0% Buyer Pays",
      cutSuffix: "cut",
      confirmBtn: "Confirm & Recalculate",
      confirmingBtn: "Updating...",
    },
    errors: {
      analyzeFailed: "Could not check this deal right now.",
      analyzeNetwork: "Network error while checking documents. Please try again.",
      uploadInvalid: "Could not read that file. Try a JPG, PNG, PDF, or audio clip.",
      uploadSuccessPrefix: "Added",
      uploadSuccessSuffix: "and re-checked all RTO rules.",
      uploadNetwork: "Upload failed due to a network error. Please try again.",
      approvalBlocked: "Approval was blocked by server safety rules.",
      approvalNetwork: "Could not complete approval right now. Please try again.",
      lockedFallback: "Locked: Complete all 3 checks before paying the seller.",
    },
    approvalReceipts: {
      whatsappSaved: "WhatsApp reply saved",
      payoutSaved: "Payment approved",
      savedProofPrefix: "Saved · Proof #",
    },
    sendOnWhatsapp: "Send on WhatsApp",
    escrowFunding: {
      buttonLabel: "Lock Buyer Funds in Escrow (Test UPI)",
      loadingLabel: "Locking Funds...",
      hintText: "Optional test UPI step (use success@razorpay)",
      fundedBadgePrefix: "Buyer Funds Locked in Escrow · Payment ID #",
      orderFailed: "Could not start Test UPI escrow funding right now.",
      verifyFailed: "Could not verify escrow funding payment.",
    },
    toasts: {
      whatsappApprovedTitle: "WhatsApp reply approved",
      payoutReleasedTitle: "Escrow payout released",
      actionFailedTitle: "Action blocked",
      dealCheckFailedTitle: "Deal check failed",
      uploadSuccessTitle: "Document verified",
      uploadFailedTitle: "Upload failed",
      escrowFundedTitle: "Buyer funds locked in escrow",
      escrowFundingFailedTitle: "Escrow funding failed",
      pdfDownloadedTitle: "Audit Summary PDF downloaded",
      pdfFailedTitle: "Could not generate PDF",
      copiedTitle: "Message copied",
      copiedDescription: "Ready to paste in WhatsApp.",
      rtoLookupFailedTitle: "RTO lookup failed",
      clarificationSavedTitle: "Clarification applied",
    },
    ownershipHistory: {
      heading: "Ownership History",
      ownerWord: "Owner",
      zeroPrevious: "0 previous owners",
      onePrevious: "1 previous owner",
      multiPrevious: "{count} previous owners",
      previousOwner: "Previous",
      currentSeller: "Current",
      presentLabel: "Present",
      rcValidPrefix: "RC valid",
      upcomingTransfer: "Next",
      buyerNextLabel: "Buyer (You)",
      form2930Label: "RTO Form 29 / 30",
      singleOwnerBenefit: "Single-owner car — clean transfer trail.",
    },
    workflow: {
      stepOfPrefix: "Step",
      backBtn: "Back",
      nextPrefix: "Next:",
      doneLabel: "All Steps Ready",
      stepLabels: ["RTO & Ownership", "Sent Papers", "WhatsApp Reply", "Safe Payment"],
    },
  },

  hi: {
    tagline: "गाड़ी डील जांच",
    navDealCheck: "डील जांच",
    navCalculator: "मेरी गाड़ी",
    navChecklist: "RTO यादी",
    navReceipts: "हिस्ट्री",
    topActionCheckMyCar: "गाड़ी जांचें",
    languageLabel: "भाषा",
    themeLabel: "थीम",
    modeLight: "लाइट",
    modeDark: "डार्क",
    stepPickScenario: "उदाहरण चुनें",
    checkingDocuments: "जांच हो रही है...",
    whatWasSent: "भेजे गए कागज़",
    itemSingular: "फ़ाइल",
    itemPlural: "फ़ाइलें",
    uploadTitle: "फ़ोटो, PDF या वॉइस नोट जोड़ें",
    chooseFile: "अपलोड",
    readingFile: "पढ़ रहे हैं...",
    trySampleNoc: "सैंपल NOC आज़माएं",
    safetyCheckTitle: "व्हाट्सऐप मैसेज जांचें",
    safetyInputPlaceholder: "जांचने के लिए मैसेज लिखें...",
    checkBtn: "जांचें",
    matchAndPayoutTitle: "पेमेंट हिसाब",
    carPriceLabel: "गाड़ी कीमत",
    tokenPaidLabel: "टोकन दिया",
    trafficFinesLabel: "ट्रैफिक चालान",
    finalPayableLabel: "बाकी पेमेंट",
    privateInfoHidden: "छुपाया गया",
    mandatoryChecksTitle: "3 जांच",
    whatsappReplyTitle: "व्हाट्सऐप जवाब",
    safetyPassed: "सही है",
    rudeBlocked: "सुधारा गया",
    blockedDraftLabel: "रोका गया मैसेज",
    copyReply: "कॉपी",
    copiedReply: "कॉपी हुआ",
    listenReply: "सुनें",
    stopListening: "रोकें",
    downloadSummary: "ऑडिट PDF डाउनलोड करें",
    finalApprovalTitle: "मंजूरी",
    payoutUnlocked: "तैयार",
    payoutLocked: "लॉक",
    approveWhatsapp: "व्हाट्सऐप भेजें",
    sendingWhatsapp: "भेज रहे हैं...",
    whatsappSent: "भेज दिया",
    approvePayPrefix: "भुगतान करें",
    processingPayout: "हो रहा है...",
    paidPrefix: "दिया गया",
    aiModelsTitle: "AI विवरण (SIE)",
    rawJsonTitle: "JSON आउटपुट",
    showSimpleView: "सरल",
    showRawJson: "JSON",
    progressSteps: ["कागज़", "RTO जांच", "व्हाट्सऐप", "पेमेंट"],
    statusLabels: {
      READY_FOR_APPROVAL: "पेमेंट सुरक्षित",
      NEEDS_CLARIFICATION: "पहले जांचें",
      HOLD_RULE_VIOLATION: "पेमेंट लॉक",
      GUARDRAIL_BLOCKED_REWRITTEN: "जवाब सुधारा",
    },
    checkTitles: {
      car: "1. गाड़ी और चेसिस मिलान",
      loan: "2. बैंक लोन NOC",
      fines: "3. चालान और UPI",
    },
    checkStates: {
      passed: "सही",
      warning: "जांचें",
      blocked: "रोका",
    },
    scenarios: {
      "case-1": { caseNumber: "केस 1", title: "सभी कागज़ सही" },
      "case-2": { caseNumber: "केस 2", title: "मराठी वॉइस + पर्ची" },
      "case-3": { caseNumber: "केस 3", title: "अंजान UPI + पर्ची" },
      "case-4": { caseNumber: "केस 4", title: "बैंक लोन बाकी" },
      "case-5": { caseNumber: "केस 5", title: "संदेश सुधारा गया" },
    },
    calculator: {
      heading: "अपनी गाड़ी जांचें",
      regLabel: "गाड़ी नंबर",
      modelLabel: "गाड़ी मॉडल",
      priceLabel: "कीमत (₹)",
      tokenLabel: "टोकन (₹)",
      challanLabel: "चालान (₹)",
      loanQuestion: "क्या RC पर बैंक लोन है?",
      bankNameLabel: "बैंक का नाम",
      nocQuestion: "क्या बैंक का Form 35 NOC मिला?",
      yesLabel: "हाँ",
      noLabel: "नहीं",
      resultHeading: "पेमेंट नतीजा",
      safeVerdict: "असली RC देखकर और Form 29/30 साइन करवाकर पैसे देना सुरक्षित है।",
      holdVerdict: "बैंक का Form 35 NOC मिले बिना पेमेंट न करें।",
      whatsappDraftHeading: "व्हाट्सऐप संदेश",
      resetBtn: "रीसेट",
    },
    checklist: {
      heading: "गाड़ी लेते समय चेकलिस्ट",
      progressSuffix: "पूरे",
      allReadyMessage: "सभी 6 जांच पूरी हुईं। अब ट्रांसफर कर सकते हैं।",
      resetChecklist: "रीसेट",
      items: [
        {
          id: "rc-original",
          title: "असली RC कार्ड",
          why: "मालिक का नाम, गाड़ी नंबर और बैंक लोन जांचें।",
        },
        {
          id: "chassis-physical",
          title: "बोनट के नीचे चेसिस नंबर",
          why: "आखिरी 5 अंक RC कार्ड से मिलाएं।",
        },
        {
          id: "form-35-noc",
          title: "बैंक का Form 35 NOC (लोन होने पर)",
          why: "इसके बिना RTO नाम ट्रांसफर नहीं करता।",
          requiredForLoanOnly: true,
        },
        {
          id: "form-29-30",
          title: "साइन किए Form 29 और Form 30",
          why: "मालिक के साइन RC से मेल खाने चाहिए।",
        },
        {
          id: "echallan-zero",
          title: "Parivahan ई-चालान जांचें",
          why: "बकाया चालान ₹0 हो या कीमत से कटे।",
        },
        {
          id: "insurance-puc",
          title: "बीमा और PUC",
          why: "14 दिनों में बीमा अपने नाम ट्रांसफर कराएं।",
        },
      ],
    },
    receipts: {
      heading: "मंजूरी हिस्ट्री",
      refreshBtn: "ताज़ा करें",
      emptyTitle: "अभी कोई रसीद नहीं",
      emptyBody: "डील जांच में मंजूरी देने पर रसीद यहाँ दिखेगी।",
    },
    rtoLookup: {
      heading: "RTO नंबर जांच",
      placeholder: "जैसे MH12AB4589",
      searchBtn: "खोजें",
      searching: "जांच रहे हैं...",
      clearBtn: "साफ़ करें",
      emptyError: "गाड़ी नंबर लिखें जैसे MH12AB4589।",
      statusClear: "सब सही",
      statusLoanActive: "बैंक लोन चालू",
      statusFinesPending: "चालान बाकी",
      statusOfficeMatched: "RTO ऑफिस मिला",
      ownerLabel: "मालिक",
      fuelColorLabel: "ईंधन और रंग",
      chassisLabel: "चेसिस",
      loanLabel: "बैंक लोन",
      loanActiveShort: "चालू",
      loanClosedShort: "NOC सही",
      noLoanShort: "कोई नहीं",
      finesLabel: "ट्रैफिक चालान",
      rcValidLabel: "RC वैधता",
      rtoOfficeLabel: "RTO ऑफिस",
      stateLabel: "राज्य",
      seriesLabel: "नंबर प्रकार",
    },
    clarification: {
      heading: "अस्पष्ट विवरण की पुष्टि करें",
      subtitle: "तीसरे व्यक्ति से आए UPI एडवांस और ट्रैफिक चालान के हिस्से की पुष्टि करें।",
      confirmSenderLabel: "हाँ, मैं पुष्टि करता हूँ कि {sender} से आया ₹10,000 का UPI मेरा टोकन है।",
      challanSplitLabel: "{amount} का ट्रैफिक चालान कैसे बाँटें?",
      split5050: "50-50 आधा-आधा",
      split100Seller: "100% विक्रेता",
      split0Buyer: "0% खरीदार भरेगा",
      cutSuffix: "कटौती",
      confirmBtn: "पुष्टि करें और हिसाब अपडेट करें",
      confirmingBtn: "अपडेट हो रहा है...",
    },
    errors: {
      analyzeFailed: "अभी इस डील की जांच नहीं हो सकी।",
      analyzeNetwork: "कागज़ जांचते समय नेटवर्क समस्या आई। कृपया फिर से कोशिश करें।",
      uploadInvalid: "यह फ़ाइल नहीं पढ़ी जा सकी। JPG, PNG, PDF या ऑडियो फ़ाइल चुनें।",
      uploadSuccessPrefix: "जोड़ा गया:",
      uploadSuccessSuffix: "और सभी RTO नियम फिर से जांचे गए।",
      uploadNetwork: "नेटवर्क समस्या से अपलोड नहीं हो सका। कृपया फिर से कोशिश करें।",
      approvalBlocked: "सुरक्षा नियमों के कारण मंजूरी रोकी गई है।",
      approvalNetwork: "अभी मंजूरी पूरी नहीं हो सकी। कृपया फिर से कोशिश करें।",
      lockedFallback: "लॉक: पैसे देने से पहले सभी 3 जांच पूरी होना ज़रूरी है।",
    },
    approvalReceipts: {
      whatsappSaved: "व्हाट्सऐप जवाब सेव हुआ",
      payoutSaved: "पेमेंट मंजूर हुआ",
      savedProofPrefix: "सेव हुआ · प्रूफ #",
    },
    sendOnWhatsapp: "WhatsApp पर भेजें",
    escrowFunding: {
      buttonLabel: "एस्क्रो में पैसे लॉक करें (टेस्ट UPI)",
      loadingLabel: "पैसे लॉक हो रहे हैं...",
      hintText: "वैकल्पिक टेस्ट UPI चरण (success@razorpay)",
      fundedBadgePrefix: "एस्क्रो में पैसे लॉक हो गए · पेमेंट ID #",
      orderFailed: "अभी टेस्ट UPI एस्क्रो शुरू नहीं हो सका।",
      verifyFailed: "एस्क्रो पेमेंट की पुष्टि नहीं हो सकी।",
    },
    toasts: {
      whatsappApprovedTitle: "व्हाट्सऐप जवाब मंजूर हुआ",
      payoutReleasedTitle: "एस्क्रो पेमेंट रिलीज़ हुआ",
      actionFailedTitle: "कार्रवाई रोकी गई",
      dealCheckFailedTitle: "डील जांच विफल हुई",
      uploadSuccessTitle: "दस्तावेज़ सत्यापित हुआ",
      uploadFailedTitle: "अपलोड विफल हुआ",
      escrowFundedTitle: "एस्क्रो में पैसे लॉक हो गए",
      escrowFundingFailedTitle: "एस्क्रो फंडिंग विफल",
      pdfDownloadedTitle: "ऑडिट सारांश PDF डाउनलोड हुई",
      pdfFailedTitle: "PDF बन नहीं सकी",
      copiedTitle: "संदेश कॉपी हो गया",
      copiedDescription: "WhatsApp में पेस्ट करने के लिए तैयार।",
      rtoLookupFailedTitle: "RTO जांच विफल",
      clarificationSavedTitle: "पुष्टि लागू की गई",
    },
    ownershipHistory: {
      heading: "मालिकाना इतिहास (RTO)",
      ownerWord: "मालिक",
      zeroPrevious: "0 पिछले मालिक",
      onePrevious: "1 पिछला मालिक",
      multiPrevious: "{count} पिछले मालिक",
      previousOwner: "पिछला",
      currentSeller: "वर्तमान",
      presentLabel: "अब तक",
      rcValidPrefix: "RC वैध",
      upcomingTransfer: "अगला",
      buyerNextLabel: "खरीदार (आप)",
      form2930Label: "RTO फॉर्म 29 / 30",
      singleOwnerBenefit: "सिंगल-ओनर गाड़ी — साफ ट्रांसफर रिकॉर्ड।",
    },
    workflow: {
      stepOfPrefix: "चरण",
      backBtn: "पीछे",
      nextPrefix: "आगे:",
      doneLabel: "सभी चरण तैयार",
      stepLabels: ["RTO व मालिक", "भेजे कागज़", "WhatsApp जवाब", "सुरक्षित पेमेंट"],
    },
  },

  mr: {
    tagline: "गाडी डील तपासणी",
    navDealCheck: "डील तपासणी",
    navCalculator: "माझी गाडी",
    navChecklist: "RTO यादी",
    navReceipts: "नोंदी",
    topActionCheckMyCar: "गाडी तपासा",
    languageLabel: "भाषा",
    themeLabel: "थीम",
    modeLight: "लाइट",
    modeDark: "डार्क",
    stepPickScenario: "उदाहरण निवडा",
    checkingDocuments: "तपासत आहे...",
    whatWasSent: "पाठवलेली कागदपत्रे",
    itemSingular: "फाइल",
    itemPlural: "फाइल्स",
    uploadTitle: "फोटो, PDF किंवा व्हॉइस नोट जोडा",
    chooseFile: "अपलोड",
    readingFile: "वाचत आहे...",
    trySampleNoc: "नमुना NOC तपासा",
    safetyCheckTitle: "व्हॉट्सॲप संदेश तपासा",
    safetyInputPlaceholder: "तपासण्यासाठी संदेश लिहा...",
    checkBtn: "तपासा",
    matchAndPayoutTitle: "पेमेंट हिशोब",
    carPriceLabel: "गाडी किंमत",
    tokenPaidLabel: "टोकन दिले",
    trafficFinesLabel: "ट्रॅफिक चलन",
    finalPayableLabel: "अंतिम रक्कम",
    privateInfoHidden: "लपवले",
    mandatoryChecksTitle: "3 तपासण्या",
    whatsappReplyTitle: "व्हॉट्सॲप उत्तर",
    safetyPassed: "सुरक्षित",
    rudeBlocked: "सुधारले",
    blockedDraftLabel: "थांबवलेला संदेश",
    copyReply: "कॉपी",
    copiedReply: "कॉपी झाले",
    listenReply: "ऐका",
    stopListening: "थांबवा",
    downloadSummary: "ऑडिट PDF डाउनलोड करा",
    finalApprovalTitle: "मंजुरी",
    payoutUnlocked: "तयार",
    payoutLocked: "लॉक",
    approveWhatsapp: "व्हॉट्सॲप पाठवा",
    sendingWhatsapp: "पाठवत आहे...",
    whatsappSent: "पाठवले",
    approvePayPrefix: "पैसे द्या",
    processingPayout: "सुरू...",
    paidPrefix: "दिले",
    aiModelsTitle: "AI तपशील (SIE)",
    rawJsonTitle: "JSON आउटपुट",
    showSimpleView: "सोपे",
    showRawJson: "JSON",
    progressSteps: ["कागदपत्रे", "RTO तपासणी", "व्हॉट्सॲप", "पेमेंट"],
    statusLabels: {
      READY_FOR_APPROVAL: "पैसे देण्यास सुरक्षित",
      NEEDS_CLARIFICATION: "आधी तपासा",
      HOLD_RULE_VIOLATION: "लॉक आहे",
      GUARDRAIL_BLOCKED_REWRITTEN: "संदेश सुधारला",
    },
    checkTitles: {
      car: "1. गाडी व चेसिस जुळणी",
      loan: "2. बँक कर्ज NOC",
      fines: "3. चलन व UPI",
    },
    checkStates: {
      passed: "बरोबर",
      warning: "तपासा",
      blocked: "थांबवले",
    },
    scenarios: {
      "case-1": { caseNumber: "केस 1", title: "सर्व कागदपत्रे क्लिअर" },
      "case-2": { caseNumber: "केस 2", title: "मराठी व्हॉइस + चिठ्ठी" },
      "case-3": { caseNumber: "केस 3", title: "अनोळखी UPI + चिठ्ठी" },
      "case-4": { caseNumber: "केस 4", title: "बँक कर्ज बाकी" },
      "case-5": { caseNumber: "केस 5", title: "संदेश सुधारला" },
    },
    calculator: {
      heading: "तुमची गाडी तपासा",
      regLabel: "गाडी क्रमांक",
      modelLabel: "गाडी मॉडेल",
      priceLabel: "किंमत (₹)",
      tokenLabel: "टोकन (₹)",
      challanLabel: "चलन (₹)",
      loanQuestion: "RC वर बँक कर्ज आहे का?",
      bankNameLabel: "बँकेचे नाव",
      nocQuestion: "बँकेचा Form 35 NOC मिळाला का?",
      yesLabel: "होय",
      noLabel: "नाही",
      resultHeading: "पेमेंट निकाल",
      safeVerdict: "मूळ RC तपासून आणि Form 29/30 वर सही घेऊन पैसे देणे सुरक्षित आहे.",
      holdVerdict: "बँकेचा Form 35 NOC मिळाल्याशिवाय पैसे देऊ नका.",
      whatsappDraftHeading: "व्हॉट्सॲप संदेश",
      resetBtn: "रीसेट",
    },
    checklist: {
      heading: "गाडी घेताना चेकलिस्ट",
      progressSuffix: "पूर्ण",
      allReadyMessage: "सर्व 6 तपासण्या पूर्ण. आता ट्रान्सफर करता येईल.",
      resetChecklist: "रीसेट",
      items: [
        {
          id: "rc-original",
          title: "मूळ RC कार्ड",
          why: "मालकाचे नाव, गाडी नंबर आणि बँक कर्ज तपासा.",
        },
        {
          id: "chassis-physical",
          title: "बॉनेटखालील चेसिस नंबर",
          why: "शेवटचे 5 अंक RC कार्डशी जुळवा.",
        },
        {
          id: "form-35-noc",
          title: "बँकेचा Form 35 NOC (कर्ज असल्यास)",
          why: "याशिवाय RTO नाव बदलत नाही.",
          requiredForLoanOnly: true,
        },
        {
          id: "form-29-30",
          title: "सही केलेले Form 29 व Form 30",
          why: "मालकाची सही RC शी जुळायला हवी.",
        },
        {
          id: "echallan-zero",
          title: "Parivahan ई-चलन तपासा",
          why: "थकीत चलन ₹0 असावे किंवा किमतीतून वजा करा.",
        },
        {
          id: "insurance-puc",
          title: "वैध इन्शुरन्स व PUC",
          why: "14 दिवसांत इन्शुरन्स तुमच्या नावावर करा.",
        },
      ],
    },
    receipts: {
      heading: "मंजुरी नोंदी",
      refreshBtn: "ताजे करा",
      emptyTitle: "अजून नोंदी नाहीत",
      emptyBody: "डील तपासणीमध्ये मंजुरी दिल्यावर पावती येथे दिसेल.",
    },
    rtoLookup: {
      heading: "RTO नंबर तपासणी",
      placeholder: "उदा. MH12AB4589",
      searchBtn: "शोधा",
      searching: "तपासत आहे...",
      clearBtn: "साफ करा",
      emptyError: "गाडी नंबर टाका जसे MH12AB4589.",
      statusClear: "क्लिअर",
      statusLoanActive: "बँक कर्ज सुरू",
      statusFinesPending: "चलन बाकी",
      statusOfficeMatched: "RTO ऑफिस सापडले",
      ownerLabel: "मालक",
      fuelColorLabel: "इंधन व रंग",
      chassisLabel: "चेसिस",
      loanLabel: "बँक कर्ज",
      loanActiveShort: "सुरू",
      loanClosedShort: "NOC क्लिअर",
      noLoanShort: "नाही",
      finesLabel: "ट्रॅफिक चलन",
      rcValidLabel: "RC वैधता",
      rtoOfficeLabel: "RTO ऑफिस",
      stateLabel: "राज्य",
      seriesLabel: "प्लेट प्रकार",
    },
    clarification: {
      heading: "अस्पष्ट तपशील निश्चित करा",
      subtitle: "अनोळखी खात्यातून आलेले UPI टोकन आणि ट्रॅफिक चलनाची वाटणी निश्चित करा.",
      confirmSenderLabel: "होय, {sender} कडून आलेले ₹10,000 चे UPI टोकन माझ्या बाजूनेच आहे.",
      challanSplitLabel: "{amount} चे ट्रॅफिक चलन कसे वाटायचे?",
      split5050: "50-50 निम्मे-निम्मे",
      split100Seller: "100% विक्रेता",
      split0Buyer: "0% खरेदीदार भरेल",
      cutSuffix: "वजा",
      confirmBtn: "निश्चित करा व हिशोब अद्ययावत करा",
      confirmingBtn: "अद्ययावत करत आहे...",
    },
    errors: {
      analyzeFailed: "सध्या या डीलची तपासणी करता आली नाही.",
      analyzeNetwork: "कागदपत्रे तपासताना नेटवर्क त्रुटी आली. कृपया पुन्हा प्रयत्न करा.",
      uploadInvalid: "ही फाइल वाचता आली नाही. JPG, PNG, PDF किंवा ऑडिओ फाइल निवडा.",
      uploadSuccessPrefix: "जोडले:",
      uploadSuccessSuffix: "आणि सर्व RTO नियम पुन्हा तपासले.",
      uploadNetwork: "नेटवर्क त्रुटीमुळे अपलोड अयशस्वी झाले. कृपया पुन्हा प्रयत्न करा.",
      approvalBlocked: "सुरक्षा नियमांमुळे मंजुरी थांबवली आहे.",
      approvalNetwork: "सध्या मंजुरी पूर्ण करता आली नाही. कृपया पुन्हा प्रयत्न करा.",
      lockedFallback: "लॉक: पैसे देण्याआधी सर्व 3 तपासण्या पूर्ण होणे आवश्यक आहे.",
    },
    approvalReceipts: {
      whatsappSaved: "व्हॉट्सॲप उत्तर सेव्ह झाले",
      payoutSaved: "पेमेंट मंजूर झाले",
      savedProofPrefix: "सेव्ह झाले · पुरावा #",
    },
    sendOnWhatsapp: "WhatsApp वर पाठवा",
    escrowFunding: {
      buttonLabel: "एस्क्रोमध्ये पैसे लॉक करा (टेस्ट UPI)",
      loadingLabel: "पैसे लॉक होत आहेत...",
      hintText: "ऐच्छिक टेस्ट UPI टप्पा (success@razorpay)",
      fundedBadgePrefix: "एस्क्रोमध्ये पैसे लॉक झाले · पेमेंट ID #",
      orderFailed: "सध्या टेस्ट UPI एस्क्रो सुरू करता आले नाही.",
      verifyFailed: "एस्क्रो पेमेंट पडताळता आले नाही.",
    },
    toasts: {
      whatsappApprovedTitle: "व्हॉट्सॲप उत्तर मंजूर झाले",
      payoutReleasedTitle: "एस्क्रो पेमेंट जारी झाले",
      actionFailedTitle: "कृती थांबवली आहे",
      dealCheckFailedTitle: "डील तपासणी अयशस्वी",
      uploadSuccessTitle: "दस्तऐवज पडताळला गेला",
      uploadFailedTitle: "अपलोड अयशस्वी झाले",
      escrowFundedTitle: "एस्क्रोमध्ये पैसे लॉक झाले",
      escrowFundingFailedTitle: "एस्क्रो फंडिंग अयशस्वी",
      pdfDownloadedTitle: "ऑडिट सारांश PDF डाउनलोड झाली",
      pdfFailedTitle: "PDF तयार करता आली नाही",
      copiedTitle: "संदेश कॉपी झाला",
      copiedDescription: "WhatsApp वर पेस्ट करण्यासाठी तयार.",
      rtoLookupFailedTitle: "RTO तपासणी अयशस्वी",
      clarificationSavedTitle: "स्पष्टीकरण लागू केले",
    },
    ownershipHistory: {
      heading: "मालकी इतिहास (RTO)",
      ownerWord: "मालक",
      zeroPrevious: "0 मागील मालक",
      onePrevious: "1 मागील मालक",
      multiPrevious: "{count} मागील मालक",
      previousOwner: "मागील",
      currentSeller: "सध्याचे",
      presentLabel: "आत्तापर्यंत",
      rcValidPrefix: "RC वैध",
      upcomingTransfer: "पुढील",
      buyerNextLabel: "खरेदीदार (तुम्ही)",
      form2930Label: "RTO फॉर्म 29 / 30",
      singleOwnerBenefit: "सिंगल-ओनर गाडी — स्वच्छ ट्रान्सफर नोंद.",
    },
    workflow: {
      stepOfPrefix: "टप्पा",
      backBtn: "मागे",
      nextPrefix: "पुढे:",
      doneLabel: "सर्व टप्पे तयार",
      stepLabels: ["RTO व मालकी", "पाठवलेले कागद", "WhatsApp उत्तर", "सुरक्षित पेमेंट"],
    },
  },
};

export function getDictionary(lang: UiLanguage): UiDictionary {
  return UI_TRANSLATIONS[lang] || UI_TRANSLATIONS.en;
}
