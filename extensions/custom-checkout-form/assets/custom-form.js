(function () {
  "use strict";

  var mount = document.getElementById("custom-checkout-form");
  if (!mount) return;

  var shop = mount.dataset.shop;
  var formConfigId = mount.dataset.formConfigId || "";
  var autoResolve = mount.dataset.autoResolve === "true";
  var variantId = mount.dataset.variantId;
  var productId = mount.dataset.productId;
  var collectionIds = mount.dataset.collectionIds || "";
  var apiBase = (mount.dataset.apiBase || "").replace(/\/$/, "");
  var buyNowFallback = mount.dataset.buyNowText || "Buy Now";
  var blockButtonSize = mount.dataset.buttonSize || "";
  var blockButtonShape = mount.dataset.buttonShape || "";
  var blockButtonCustomHeight = mount.dataset.buttonCustomHeight || "";
  var blockButtonCustomFontSize = mount.dataset.buttonCustomFontSize || "";
  var blockButtonCustomPaddingX = mount.dataset.buttonCustomPaddingX || "";
  var matchAddToCart = mount.dataset.matchAddToCart === "true";

  if (!shop || !apiBase) {
    mount.innerHTML = '<p class="ccf-error">' + escapeHtml(t("loadingConfig")) + "</p>";
    return;
  }

  if (!formConfigId && !autoResolve) {
    mount.innerHTML = '<p class="ccf-error">' + escapeHtml(t("missingForm")) + "</p>";
    return;
  }

  var state = {
    config: null,
    step: 1,
    values: {},
    errors: {},
    sessionId: getSessionId(),
    uploading: {},
    open: false,
    submitting: false,
    lastOrderName: "",
  };

  var overlayEl = null;

  function getSessionId() {
    var key = "ccf_session_" + shop;
    try {
      var existing = localStorage.getItem(key);
      if (existing) return existing;
      var id = "s_" + Math.random().toString(36).slice(2) + Date.now();
      localStorage.setItem(key, id);
      return id;
    } catch (e) {
      return "s_anon_" + Date.now();
    }
  }

  function gidVariant(id) {
    if (!id) return "";
    if (String(id).indexOf("gid://") === 0) return id;
    return "gid://shopify/ProductVariant/" + id;
  }

  function fetchConfig() {
    var url;
    if (formConfigId) {
      url =
        apiBase +
        "/api/storefront/form-configs/" +
        encodeURIComponent(formConfigId) +
        "?shop=" +
        encodeURIComponent(shop);
    } else {
      url =
        apiBase +
        "/api/storefront/form-configs/resolve?shop=" +
        encodeURIComponent(shop);
      if (productId) url += "&product_id=" + encodeURIComponent(productId);
      if (collectionIds) {
        url += "&collection_ids=" + encodeURIComponent(collectionIds);
      }
    }

    return fetch(url).then(function (r) {
      return r.json().then(function (data) {
        if (!r.ok) throw new Error(data.error?.message || t("failedLoad"));
        return data;
      });
    });
  }

  function trackEvent(eventType, stepNumber) {
    if (!state.config) return;
    fetch(apiBase + "/api/storefront/analytics-event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        shop: shop,
        form_config_id: state.config.id,
        session_id: state.sessionId,
        step_number: stepNumber,
        event_type: eventType,
      }),
    }).catch(function () {});
  }

  function isFieldVisible(field) {
    var logic = field.conditional_logic;
    if (!logic || !logic.show_if_field_id) return true;
    var triggerValue = (state.values[logic.show_if_field_id] || "").trim();
    return triggerValue === String(logic.equals || "");
  }

  function visibleFieldsForStep(step) {
    return state.config.fields.filter(function (f) {
      return f.step_number === step && isFieldVisible(f);
    });
  }

  function fieldAttrs(field, id, err, extra) {
    var required = field.validation_rules && field.validation_rules.required;
    var attrs =
      ' id="ccf-' +
      id +
      '" data-field="' +
      id +
      '" aria-describedby="ccf-err-' +
      id +
      '"';
    if (required) attrs += ' aria-required="true"';
    if (err) attrs += ' aria-invalid="true"';
    if (extra) attrs += " " + extra;
    return attrs;
  }

  function renderField(field) {
    var id = field.id;
    var val = state.values[id] || "";
    var err = state.errors[id];
    var required = field.validation_rules && field.validation_rules.required;
    var html = '<div class="ccf-field" data-field-wrap="' + id + '">';
    var type = field.field_type;

    if (type === "radio") {
      var radioOpts = (field.options && field.options.options) || [];
      html +=
        '<fieldset class="ccf-fieldset"><legend class="ccf-legend">' +
        escapeHtml(field.label) +
        (required ? ' <span aria-hidden="true">*</span>' : "") +
        "</legend><div class=\"ccf-choice-grid\" role=\"radiogroup\">";
      radioOpts.forEach(function (o) {
        var selected = val === o;
        html +=
          '<button type="button" class="ccf-choice' +
          (selected ? " is-selected" : "") +
          '" data-choice-field="' +
          id +
          '" data-choice-value="' +
          escapeHtml(o) +
          '" aria-pressed="' +
          (selected ? "true" : "false") +
          '">' +
          escapeHtml(o) +
          "</button>";
      });
      html += "</div></fieldset>";
    } else if (type === "quantity") {
      html += '<label for="ccf-' + id + '">' + escapeHtml(field.label);
      if (required) html += ' <span aria-hidden="true">*</span>';
      html += "</label>";
      html +=
        '<div class="ccf-qty"><button type="button" data-qty="-1" data-qty-field="' +
        id +
        '" aria-label="' + escapeHtml(t("decreaseQty")) + '">−</button>';
      html +=
        '<input type="number" min="1"' +
        fieldAttrs(field, id, err) +
        ' value="' +
        escapeHtml(val || "1") +
        '" />';
      html +=
        '<button type="button" data-qty="1" data-qty-field="' +
        id +
        '" aria-label="' + escapeHtml(t("increaseQty")) + '">+</button></div>';
    } else if (type === "checkbox") {
      html +=
        '<label class="ccf-toggle"><input type="checkbox"' +
        fieldAttrs(field, id, err) +
        (val === "true" ? " checked" : "") +
        " /> " +
        escapeHtml(field.label) +
        (required ? " *" : "") +
        "</label>";
    } else {
      html += '<label for="ccf-' + id + '">' + escapeHtml(field.label);
      if (required) html += ' <span aria-hidden="true">*</span>';
      html += "</label>";

      if (type === "long_text") {
        html +=
          "<textarea rows=\"3\"" +
          fieldAttrs(field, id, err, 'placeholder="' + escapeHtml(t("writeHere")) + '"') +
          ">" +
          escapeHtml(val) +
          "</textarea>";
      } else if (type === "dropdown") {
        var opts = (field.options && field.options.options) || [];
        html += "<select" + fieldAttrs(field, id, err) + ">";
        html += '<option value="">' + escapeHtml(t("selectOption")) + "</option>";
        opts.forEach(function (o) {
          html +=
            '<option value="' +
            escapeHtml(o) +
            '"' +
            (val === o ? " selected" : "") +
            ">" +
            escapeHtml(o) +
            "</option>";
        });
        html += "</select>";
      } else if (type === "date") {
        html +=
          '<input type="date"' +
          fieldAttrs(field, id, err) +
          ' value="' +
          escapeHtml(val) +
          '" />';
      } else if (type === "email") {
        html +=
          '<input type="email" autocomplete="email" inputmode="email"' +
          fieldAttrs(field, id, err, 'placeholder="name@example.com"') +
          ' value="' +
          escapeHtml(val) +
          '" />';
      } else if (type === "phone") {
        html +=
          '<input type="tel" autocomplete="tel" inputmode="tel"' +
          fieldAttrs(field, id, err, 'placeholder="+92 300 1234567"') +
          ' value="' +
          escapeHtml(val) +
          '" />';
      } else if (type === "full_name") {
        html +=
          '<input type="text" autocomplete="name"' +
          fieldAttrs(field, id, err, 'placeholder="' + escapeHtml(t("fullName")) + '"') +
          ' value="' +
          escapeHtml(val) +
          '" />';
      } else if (type === "address") {
        html +=
          "<textarea rows=\"2\" autocomplete=\"street-address\"" +
          fieldAttrs(field, id, err, 'placeholder="' + escapeHtml(t("streetAddress")) + '"') +
          ">" +
          escapeHtml(val) +
          "</textarea>";
      } else if (type === "city") {
        html +=
          '<input type="text" autocomplete="address-level2"' +
          fieldAttrs(field, id, err, 'placeholder="' + escapeHtml(t("city")) + '"') +
          ' value="' +
          escapeHtml(val) +
          '" />';
      } else if (type === "postal_code") {
        html +=
          '<input type="text" autocomplete="postal-code"' +
          fieldAttrs(field, id, err, 'placeholder="' + escapeHtml(t("postalCode")) + '"') +
          ' value="' +
          escapeHtml(val) +
          '" />';
      } else if (type === "country") {
        html +=
          '<input type="text" autocomplete="country"' +
          fieldAttrs(field, id, err, 'placeholder="PK"') +
          ' value="' +
          escapeHtml(val || "PK") +
          '" />';
      } else if (type === "file_upload") {
        html +=
          '<input type="file"' +
          fieldAttrs(field, id, err).replace(
            'data-field="' + id + '"',
            'data-file="' + id + '"',
          ) +
          " />";
        if (val) {
          html += '<p class="ccf-file-name">Uploaded</p>';
        }
        if (state.uploading[id]) {
          html += '<p class="ccf-uploading" aria-live="polite">Uploading…</p>';
        }
      } else {
        html +=
          '<input type="text"' +
          fieldAttrs(field, id, err) +
          ' value="' +
          escapeHtml(val) +
          '" />';
      }
    }

    html +=
      '<p id="ccf-err-' +
      id +
      '" class="ccf-error" role="alert"' +
      (err ? "" : " hidden") +
      ">" +
      (err ? escapeHtml(err) : "") +
      "</p>";
    html += "</div>";
    return html;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function steps() {
    var stepsSet = {};
    state.config.fields.forEach(function (f) {
      if (isFieldVisible(f) || !f.conditional_logic) {
        stepsSet[f.step_number] = true;
      }
    });
    Object.keys(stepsSet).forEach(function (s) {
      if (visibleFieldsForStep(Number(s)).length === 0) {
        delete stepsSet[s];
      }
    });
    return Object.keys(stepsSet)
      .map(Number)
      .sort(function (a, b) {
        return a - b;
      });
  }

  function theme() {
    return state.config.theme || {};
  }

  function primaryColor() {
    return theme().primaryColor || "#008060";
  }

  function buttonSize() {
    if (
      blockButtonSize === "sm" ||
      blockButtonSize === "lg" ||
      blockButtonSize === "md" ||
      blockButtonSize === "custom"
    ) {
      return blockButtonSize;
    }
    var size = theme().buttonSize;
    if (size === "sm" || size === "lg" || size === "custom") return size;
    return "md";
  }

  function buttonShape() {
    if (
      blockButtonShape === "square" ||
      blockButtonShape === "pill" ||
      blockButtonShape === "rounded"
    ) {
      return blockButtonShape;
    }
    var shape = theme().buttonShape;
    return shape === "square" || shape === "pill" ? shape : "rounded";
  }

  function parsePx(value, fallback) {
    var n = Number(value);
    return n > 0 ? n : fallback;
  }

  function customButtonStyleInline() {
    if (buttonSize() !== "custom") return "";
    var cfg = theme();
    var height = parsePx(
      blockButtonCustomHeight || cfg.buttonCustomHeight,
      50,
    );
    var fontSize = parsePx(
      blockButtonCustomFontSize || cfg.buttonCustomFontSize,
      16,
    );
    var padX = parsePx(
      blockButtonCustomPaddingX || cfg.buttonCustomPaddingX,
      24,
    );
    var padY = Math.max(8, Math.round(height * 0.28));
    return (
      ";--ccf-button-min-height:" +
      height +
      "px;--ccf-secondary-button-min-height:" +
      Math.max(height - 4, 32) +
      "px;--ccf-button-font-size:" +
      fontSize +
      "px;--ccf-button-padding-x:" +
      padX +
      "px;--ccf-button-padding-y:" +
      padY +
      "px"
    );
  }

  function locale() {
    return theme().language === "ur" ? "ur" : "en";
  }

  function t(key) {
    var dict = {
      en: {
        loadingConfig: "Configure app API base URL in the theme editor.",
        missingForm: "Set a form config ID or enable auto-resolve in the theme editor.",
        failedLoad: "Failed to load form",
        decreaseQty: "Decrease quantity",
        increaseQty: "Increase quantity",
        writeHere: "Write here...",
        selectOption: "Select...",
        fullName: "Full name",
        streetAddress: "Street address",
        city: "City",
        postalCode: "Postal code",
        checkout: "Checkout",
        checkoutForm: "Checkout form",
        close: "Close",
        step: "Step",
        of: "of",
        back: "Back",
        next: "Next",
        placingOrder: "Placing order...",
        placeOrder: "Place order",
        uploadFailed: "Upload failed",
        submitFailed: "Submit failed",
        genericError: "Something went wrong. Please try again.",
        orderConfirmed: "Order confirmed",
        orderPlaced: "Order placed",
        yourOrder: "your order",
        thankYou: "Thank you!",
        placedSuffix: "has been placed.",
        pendingNote:
          "Payment is pending (Cash on delivery / pay later). Our team will confirm your order.",
        viewOrderStatus: "View order status",
        whatsapp: "Chat on WhatsApp",
      },
      ur: {
        loadingConfig: "تھیم ایڈیٹر میں ایپ API بیس URL سیٹ کریں۔",
        missingForm: "فارم کنفیگ ID دیں یا آٹو ریزولو آن کریں۔",
        failedLoad: "فارم لوڈ نہیں ہو سکا",
        decreaseQty: "مقدار کم کریں",
        increaseQty: "مقدار بڑھائیں",
        writeHere: "یہاں لکھیں...",
        selectOption: "منتخب کریں...",
        fullName: "پورا نام",
        streetAddress: "پتہ",
        city: "شہر",
        postalCode: "پوسٹل کوڈ",
        checkout: "چیک آؤٹ",
        checkoutForm: "چیک آؤٹ فارم",
        close: "بند کریں",
        step: "مرحلہ",
        of: "میں سے",
        back: "واپس",
        next: "اگلا",
        placingOrder: "آرڈر کیا جا رہا ہے...",
        placeOrder: "آرڈر کریں",
        uploadFailed: "اپ لوڈ ناکام ہو گیا",
        submitFailed: "جمع نہیں ہو سکا",
        genericError: "کچھ غلط ہو گیا۔ دوبارہ کوشش کریں۔",
        orderConfirmed: "آرڈر کی تصدیق",
        orderPlaced: "آرڈر ہو گیا",
        yourOrder: "آپ کا آرڈر",
        thankYou: "شکریہ!",
        placedSuffix: "موصول ہو گیا ہے۔",
        pendingNote:
          "ادائیگی ابھی باقی ہے (کیش آن ڈیلیوری / بعد میں ادائیگی)۔ ہماری ٹیم آپ کے آرڈر کی تصدیق کرے گی۔",
        viewOrderStatus: "آرڈر اسٹیٹس دیکھیں",
        whatsapp: "واٹس ایپ پر رابطہ کریں",
      },
    };

    return dict[locale()][key] || dict.en[key] || key;
  }

  function whatsappUrl() {
    var cfg = theme();
    if (!cfg.whatsappEnabled || !cfg.whatsappNumber) return "";
    var number = String(cfg.whatsappNumber).replace(/[^\d]/g, "");
    if (!number) return "";
    var message = whatsappMessage(state.lastOrderName || t("yourOrder"));
    return "https://wa.me/" + number + "?text=" + encodeURIComponent(message);
  }

  function whatsappMessage(orderName) {
    var template = String(theme().whatsappMessage || "").trim();
    if (!template) {
      return locale() === "ur"
        ? "السلام علیکم، میں نے " + orderName + " کے نام سے آرڈر کیا ہے۔"
        : "Hi, I placed order " + orderName + ".";
    }
    return template.replace(/\{\{\s*order_name\s*\}\}/g, orderName);
  }

  function findAddToCartButton() {
    return document.querySelector(
      'form[action*="/cart/add"] button[type="submit"], form[action*="/cart/add"] [name="add"], .product-form__submit, .product-form__cart-submit, button.product-form__submit',
    );
  }

  function copyButtonStyle(source, target, keepBackground) {
    if (!source || !target) return;
    var style = window.getComputedStyle(source);
    target.style.width = "100%";
    target.style.display = "flex";
    target.style.alignItems = "center";
    target.style.justifyContent = "center";
    target.style.borderRadius = style.borderRadius;
    target.style.fontWeight = style.fontWeight;
    target.style.fontSize = style.fontSize;
    target.style.fontFamily = style.fontFamily;
    target.style.padding = style.padding;
    target.style.minHeight = style.minHeight;
    target.style.lineHeight = style.lineHeight;
    target.style.letterSpacing = style.letterSpacing;
    target.style.textTransform = style.textTransform;
    target.style.border = style.border;
    target.style.boxShadow = style.boxShadow;
    if (!keepBackground) {
      target.style.background = style.backgroundColor;
      target.style.color = style.color;
    }
  }

  function applyAddToCartMatch() {
    if (!matchAddToCart) return;
    var launcher = mount.querySelector(".ccf-launcher");
    if (!launcher) return;
    var cartBtn = findAddToCartButton();
    launcher.classList.add("ccf-match-cart");
    var buyNow = launcher.querySelector(".ccf-buy-now");
    var wa = launcher.querySelector(".ccf-whatsapp-launcher");
    if (cartBtn && buyNow) {
      copyButtonStyle(cartBtn, buyNow, false);
    } else if (buyNow) {
      buyNow.style.width = "100%";
      buyNow.style.borderRadius = "0";
      buyNow.style.fontWeight = "400";
      buyNow.style.background = "#111";
      buyNow.style.color = "#fff";
      buyNow.style.boxShadow = "none";
    }
    if (cartBtn && wa) {
      copyButtonStyle(cartBtn, wa, true);
    } else if (buyNow && wa) {
      copyButtonStyle(buyNow, wa, true);
    }
  }

  function renderLauncher() {
    var label =
      theme().buyNowText || buyNowFallback || (locale() === "ur" ? "ابھی خریدیں" : "Buy Now");
    var waUrl = whatsappUrl();
    var waText = theme().whatsappButtonText || t("whatsapp");
    mount.innerHTML =
      '<div class="ccf-launcher' +
      (matchAddToCart ? " ccf-match-cart" : "") +
      '" style="--ccf-primary:' +
      primaryColor() +
      customButtonStyleInline() +
      '" data-button-size="' +
      buttonSize() +
      '" data-button-shape="' +
      buttonShape() +
      '">' +
      '<button type="button" class="ccf-buy-now" data-action="open">' +
      escapeHtml(label) +
      "</button>" +
      (waUrl
        ? '<a class="ccf-whatsapp-launcher" href="' +
          escapeHtml(waUrl) +
          '" target="_blank" rel="noopener noreferrer">' +
          escapeHtml(waText) +
          "</a>"
        : "") +
      "</div>";
    var btn = mount.querySelector('[data-action="open"]');
    if (btn) {
      btn.addEventListener("click", openModal);
    }
    requestAnimationFrame(applyAddToCartMatch);
    setTimeout(applyAddToCartMatch, 150);
  }

  function closeModal() {
    state.open = false;
    document.body.classList.remove("ccf-modal-open");
    if (overlayEl && overlayEl.parentNode) {
      overlayEl.parentNode.removeChild(overlayEl);
    }
    overlayEl = null;
    renderLauncher();
  }

  function openModal() {
    state.open = true;
    state.errors = {};
    state.step = steps()[0] || 1;
    document.body.classList.add("ccf-modal-open");
    renderModal();
  }

  function renderModal() {
    var themeConfig = theme();
    var stepList = steps();
    if (stepList.indexOf(state.step) === -1) {
      state.step = stepList[0] || 1;
    }
    var current = state.step;
    var fields = visibleFieldsForStep(current);
    var stepIndex = stepList.indexOf(current);
    var progress = stepList.length
      ? ((stepIndex + 1) / stepList.length) * 100
      : 100;

    trackEvent("step_view", current);

    if (!overlayEl) {
      overlayEl = document.createElement("div");
      overlayEl.className = "ccf-overlay";
      document.body.appendChild(overlayEl);
    }

    var html =
      '<div class="ccf-modal" role="dialog" aria-modal="true" aria-label="' +
      escapeHtml(state.config.name || t("checkoutForm")) +
      '" dir="' +
      (locale() === "ur" ? "rtl" : "ltr") +
      '" data-button-size="' +
      buttonSize() +
      '" data-button-shape="' +
      buttonShape() +
      '" style="--ccf-primary:' +
      (themeConfig.primaryColor || "#008060") +
      customButtonStyleInline() +
      '">';
    html += '<div class="ccf-modal-header">';
    html +=
      '<h2 class="ccf-modal-title">' +
      escapeHtml(state.config.name || t("checkout")) +
      "</h2>";
    html +=
      '<button type="button" class="ccf-close" data-action="close" aria-label="' +
      escapeHtml(t("close")) +
      '">×</button>';
    html += "</div>";
    html +=
      '<form class="ccf-form" novalidate>';
    html +=
      '<div class="ccf-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' +
      Math.round(progress) +
      '"><div class="ccf-progress-bar" style="width:' +
      progress +
      '%"></div></div>';
    html +=
      '<div class="ccf-steps" aria-live="polite">' +
      escapeHtml(t("step")) +
      " " +
      (stepIndex + 1) +
      " " +
      escapeHtml(t("of")) +
      " " +
      stepList.length +
      "</div>";
    fields.forEach(function (f) {
      html += renderField(f);
    });
    html += '<div class="ccf-actions">';
    if (current > stepList[0]) {
      html +=
        '<button type="button" class="ccf-btn ccf-secondary" data-action="back">' +
        escapeHtml(t("back")) +
        "</button>";
    }
    if (current < stepList[stepList.length - 1]) {
      html +=
        '<button type="button" class="ccf-btn" data-action="next">' +
        escapeHtml(t("next")) +
        "</button>";
    } else {
      html +=
        '<button type="button" class="ccf-btn" data-action="submit"' +
        (state.submitting ? " disabled" : "") +
        ">" +
        escapeHtml(
          state.submitting
            ? t("placingOrder")
            : themeConfig.buttonText || t("placeOrder"),
        ) +
        "</button>";
    }
    html += "</div>";
    html +=
      '<input type="text" name="website" class="ccf-honeypot" tabindex="-1" autocomplete="off" />';
    html +=
      '<p class="ccf-error ccf-submit-error" role="alert" aria-live="assertive"></p>';
    html += "</form></div>";

    overlayEl.innerHTML = html;
    bindEvents();
    var firstInput = overlayEl.querySelector(
      "input:not([type=hidden]), select, textarea, button.ccf-choice, button.ccf-btn",
    );
    if (firstInput) firstInput.focus();
  }

  function collectValues() {
    var root = overlayEl || mount;
    root.querySelectorAll("[data-field]").forEach(function (el) {
      var id = el.getAttribute("data-field");
      if (el.type === "checkbox") {
        state.values[id] = el.checked ? "true" : "";
      } else if (el.type === "radio") {
        if (el.checked) state.values[id] = el.value;
      } else {
        state.values[id] = el.value;
      }
    });
  }

  function uploadFile(fieldId, file) {
    state.uploading[fieldId] = true;
    state.errors[fieldId] = "";
    renderModal();

    var body = new FormData();
    body.append("shop", shop);
    body.append("form_config_id", state.config.id);
    body.append("form_field_id", fieldId);
    body.append("file", file);

    return fetch(apiBase + "/api/storefront/upload", {
      method: "POST",
      body: body,
    })
      .then(function (r) {
        return r.json().then(function (data) {
          if (!r.ok) throw new Error(data.error?.message || t("uploadFailed"));
          state.values[fieldId] = data.url;
          delete state.uploading[fieldId];
          renderModal();
        });
      })
      .catch(function (e) {
        delete state.uploading[fieldId];
        state.errors[fieldId] = e.message || t("uploadFailed");
        renderModal();
      });
  }

  function currentVariantId() {
    var selected = document.querySelector(
      'form[action*="/cart/add"] [name="id"], [name="id"][form]',
    );
    if (selected && selected.value) return selected.value;
    return variantId;
  }

  function placeOrder(submitBtn) {
    collectValues();
    trackEvent("submit_start", state.step);
    var honeypot = overlayEl.querySelector(".ccf-honeypot");
    var errEl = overlayEl.querySelector(".ccf-submit-error");
    errEl.textContent = "";
    state.submitting = true;
    if (submitBtn) submitBtn.disabled = true;

    var quantity = 1;
    state.config.fields.forEach(function (f) {
      if (f.field_type === "quantity" && state.values[f.id]) {
        quantity = Number(state.values[f.id]) || 1;
      }
    });

    var visibleIds = {};
    state.config.fields.forEach(function (f) {
      if (isFieldVisible(f)) visibleIds[f.id] = true;
    });

    var body = {
      shop: shop,
      form_config_id: state.config.id,
      cart: [
        {
          variant_id: gidVariant(currentVariantId()),
          quantity: quantity,
        },
      ],
      responses: state.config.fields
        .filter(function (f) {
          return visibleIds[f.id] && f.field_type !== "quantity";
        })
        .map(function (f) {
          return { form_field_id: f.id, value: state.values[f.id] || "" };
        }),
      website: honeypot ? honeypot.value : "",
    };

    fetch(apiBase + "/api/storefront/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
      .then(function (r) {
        return r.json().then(function (data) {
          if (!r.ok) {
            if (data.error && data.error.fields) {
              data.error.fields.forEach(function (fe) {
                state.errors[fe.form_field_id] = fe.message;
              });
              state.submitting = false;
              renderModal();
              throw new Error("validation");
            }
            throw new Error(data.error?.message || t("submitFailed"));
          }
          return data;
        });
      })
      .then(function (data) {
        state.submitting = false;
        if (data.mode === "direct_order") {
          showThankYou(data);
          return;
        }
        if (data.checkout_url) {
          window.location.href = data.checkout_url;
        }
      })
      .catch(function (e) {
        state.submitting = false;
        if (e.message !== "validation") {
          errEl.textContent =
            e.message || t("genericError");
          if (submitBtn) submitBtn.disabled = false;
        }
      });
  }

  function showThankYou(data) {
    if (!overlayEl) return;
    var orderName = data.order_name || t("yourOrder");
    var statusUrl = data.order_status_url;
    state.lastOrderName = orderName;
    var waUrl = whatsappUrl();
    var waText = theme().whatsappButtonText || t("whatsapp");
    var html =
      '<div class="ccf-modal" role="dialog" aria-modal="true" aria-label="' +
      escapeHtml(t("orderConfirmed")) +
      '" dir="' +
      (locale() === "ur" ? "rtl" : "ltr") +
      '" data-button-size="' +
      buttonSize() +
      '" data-button-shape="' +
      buttonShape() +
      '" style="--ccf-primary:' +
      primaryColor() +
      customButtonStyleInline() +
      '">';
    html += '<div class="ccf-modal-header">';
    html += '<h2 class="ccf-modal-title">' + escapeHtml(t("orderPlaced")) + "</h2>";
    html +=
      '<button type="button" class="ccf-close" data-action="close" aria-label="' +
      escapeHtml(t("close")) +
      '">×</button>';
    html += "</div>";
    html += '<div class="ccf-form ccf-success">';
    html += '<div class="ccf-success-icon" aria-hidden="true">✓</div>';
    html +=
      "<p><strong>" +
      escapeHtml(t("thankYou")) +
      "</strong> " +
      escapeHtml(orderName) +
      " " +
      escapeHtml(t("placedSuffix")) +
      "</p>";
    html +=
      '<p class="ccf-success-note">' + escapeHtml(t("pendingNote")) + "</p>";
    if (statusUrl) {
      html +=
        '<a class="ccf-btn" href="' +
        escapeHtml(statusUrl) +
        '">' +
        escapeHtml(t("viewOrderStatus")) +
        "</a>";
    }
    if (waUrl) {
      html +=
        '<a class="ccf-btn ccf-whatsapp-btn" href="' +
        escapeHtml(waUrl) +
        '" target="_blank" rel="noopener noreferrer">' +
        escapeHtml(waText) +
        "</a>";
    }
    html +=
      '<button type="button" class="ccf-btn ccf-secondary" data-action="close" style="margin-top:0.75rem;width:100%">' +
      escapeHtml(t("close")) +
      "</button>";
    html += "</div></div>";
    overlayEl.innerHTML = html;
    overlayEl.querySelectorAll('[data-action="close"]').forEach(function (btn) {
      btn.addEventListener("click", closeModal);
    });
    overlayEl.addEventListener("click", function (e) {
      if (e.target === overlayEl) closeModal();
    });
  }

  function bindEvents() {
    if (!overlayEl) return;

    overlayEl.addEventListener("click", function (e) {
      if (e.target === overlayEl) closeModal();
    });

    var closeBtn = overlayEl.querySelector('[data-action="close"]');
    if (closeBtn) closeBtn.addEventListener("click", closeModal);

    overlayEl.querySelectorAll("[data-field]").forEach(function (el) {
      el.addEventListener("change", function () {
        collectValues();
        if (el.type === "checkbox" || el.tagName === "SELECT") {
          renderModal();
        }
      });
      el.addEventListener("input", collectValues);
    });

    overlayEl.querySelectorAll("[data-choice-field]").forEach(function (el) {
      el.addEventListener("click", function () {
        var fieldId = el.getAttribute("data-choice-field");
        var value = el.getAttribute("data-choice-value");
        state.values[fieldId] = value;
        renderModal();
      });
    });

    overlayEl.querySelectorAll("[data-qty]").forEach(function (el) {
      el.addEventListener("click", function () {
        var fieldId = el.getAttribute("data-qty-field");
        var delta = Number(el.getAttribute("data-qty"));
        var current = Number(state.values[fieldId] || 1);
        var next = Math.max(1, current + delta);
        state.values[fieldId] = String(next);
        renderModal();
      });
    });

    overlayEl.querySelectorAll("[data-file]").forEach(function (el) {
      el.addEventListener("change", function () {
        var fieldId = el.getAttribute("data-file");
        var file = el.files && el.files[0];
        if (file) uploadFile(fieldId, file);
      });
    });

    var back = overlayEl.querySelector('[data-action="back"]');
    if (back) {
      back.addEventListener("click", function () {
        collectValues();
        var stepList = steps();
        var idx = stepList.indexOf(state.step);
        if (idx > 0) state.step = stepList[idx - 1];
        renderModal();
      });
    }

    var next = overlayEl.querySelector('[data-action="next"]');
    if (next) {
      next.addEventListener("click", function () {
        collectValues();
        var stepList = steps();
        var idx = stepList.indexOf(state.step);
        if (idx < stepList.length - 1) state.step = stepList[idx + 1];
        renderModal();
      });
    }

    var submit = overlayEl.querySelector('[data-action="submit"]');
    if (submit) {
      submit.addEventListener("click", function () {
        placeOrder(submit);
      });
    }

    document.addEventListener(
      "keydown",
      function onKey(e) {
        if (e.key === "Escape" && state.open) {
          closeModal();
          document.removeEventListener("keydown", onKey);
        }
      },
      { once: false },
    );
  }

  fetchConfig()
    .then(function (config) {
      state.config = config;
      state.step = steps()[0] || 1;
      config.fields.forEach(function (f) {
        if (f.field_type === "quantity" && !state.values[f.id]) {
          state.values[f.id] = "1";
        }
        if (f.field_type === "country" && !state.values[f.id]) {
          state.values[f.id] = "PK";
        }
      });
      renderLauncher();
    })
    .catch(function (e) {
      mount.innerHTML = '<p class="ccf-error">' + escapeHtml(e.message) + "</p>";
    });
})();
