(() => {
  "use strict";

  const PIX_CONFIG = {
    key: "acarolinegondim@gmail.com",
    merchantName: "ANA CAROLINE GONDIM",
    merchantCity: "VILA VELHA",
    txid: "***"
  };

  const GIFTS = [
    {
      id: "ramen",
      emoji: "🍜",
      title: "Ramen & Dim Sum de boas-vindas",
      desc: "Nossa primeira refeição oficial no Oriente para celebrar a chegada.",
      amount: 150
    },
    {
      id: "cha",
      emoji: "🍵",
      title: "Cerimônia do Chá em Kyoto ou Xangai",
      desc: "Uma pausa zen e inesquecível para brindar os 10 anos de casamento.",
      amount: 200
    },
    {
      id: "trem",
      emoji: "🚄",
      title: "Passagem no Trem-Bala",
      desc: "Shinkansen no Japão ou trem de alta velocidade na China a 300 km/h.",
      amount: 350
    },
    {
      id: "muralha",
      emoji: "🏯",
      title: "Grande Muralha ou Templos de Nara",
      desc: "Um dia inteiro de história, cultura milenar e fotos para a vida toda.",
      amount: 450
    },
    {
      id: "jantar",
      emoji: "🍣",
      title: "Jantar romântico de 10 anos",
      desc: "Um jantar especial de bodas em Tóquio ou com vista iluminada em Xangai.",
      amount: 600
    },
    {
      id: "hotel",
      emoji: "🏨",
      title: "Uma noite de hotel boutique",
      desc: "Descanso merecido depois de bater perna pelo outro lado do mundo.",
      amount: 850
    },
    {
      id: "voo",
      emoji: "✈️",
      title: "Upgrade de conforto no voo",
      desc: "Porque mais de 24 horas de viagem merecem pernas esticadas!",
      amount: 1200
    },
    {
      id: "livre",
      emoji: "✨",
      title: "Cota Surpresa — Valor livre",
      desc: "Qualquer valor escolhido com carinho ajuda a realizar esse sonho.",
      amount: null
    }
  ];

  // --- Pix BR Code (EMVCo / Banco Central do Brasil) ---
  function emvField(id, value) {
    const len = String(value.length).padStart(2, "0");
    return `${id}${len}${value}`;
  }

  function crc16CCITT(str) {
    let crc = 0xffff;
    for (let i = 0; i < str.length; i++) {
      crc ^= str.charCodeAt(i) << 8;
      for (let j = 0; j < 8; j++) {
        crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) : (crc << 1);
        crc &= 0xffff;
      }
    }
    return crc.toString(16).toUpperCase().padStart(4, "0");
  }

  function buildPixPayload(amount) {
    const gui = emvField("00", "br.gov.bcb.pix");
    const key = emvField("01", PIX_CONFIG.key);
    const merchantAccount = emvField("26", gui + key);
    const additional = emvField("62", emvField("05", PIX_CONFIG.txid));

    let payload =
      emvField("00", "01") +
      merchantAccount +
      emvField("52", "0000") +
      emvField("53", "986");

    if (typeof amount === "number" && Number.isFinite(amount) && amount > 0) {
      payload += emvField("54", amount.toFixed(2));
    }

    payload +=
      emvField("58", "BR") +
      emvField("59", PIX_CONFIG.merchantName) +
      emvField("60", PIX_CONFIG.merchantCity) +
      additional +
      "6304";

    return payload + crc16CCITT(payload);
  }

  // --- Pure JS ISO/IEC 18004 QR Code Encoder (Byte Mode, Level L, Versions 1..10) ---
  const QR_SPEC = {
    // version: [totalCodewords, ecPerBlock, numBlocks] for ECC Level L
    1: [26, 7, 1],
    2: [44, 10, 1],
    3: [70, 15, 1],
    4: [100, 20, 1],
    5: [134, 26, 1],
    6: [172, 18, 2],
    7: [196, 20, 2],
    8: [242, 24, 2],
    9: [292, 30, 2],
    10: [346, 18, 4]
  };

  const ALIGN_POS = {
    1: [],
    2: [6, 18],
    3: [6, 22],
    4: [6, 26],
    5: [6, 30],
    6: [6, 34],
    7: [6, 22, 38],
    8: [6, 24, 42],
    9: [6, 26, 46],
    10: [6, 28, 50]
  };

  function gfMul(x, y) {
    let z = 0;
    for (let i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11d);
      z ^= ((y >>> i) & 1) * x;
    }
    return z;
  }

  function rsGeneratorPoly(degree) {
    const poly = new Uint8Array(degree);
    poly[degree - 1] = 1;
    let root = 1;
    for (let i = 0; i < degree; i++) {
      for (let j = 0; j < degree; j++) {
        poly[j] = gfMul(poly[j], root);
        if (j + 1 < degree) poly[j] ^= poly[j + 1];
      }
      root = gfMul(root, 0x02);
    }
    return poly;
  }

  function rsRemainder(data, ecLen) {
    const gen = rsGeneratorPoly(ecLen);
    const rem = new Uint8Array(ecLen);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ rem[0];
      rem.copyWithin(0, 1);
      rem[ecLen - 1] = 0;
      for (let j = 0; j < ecLen; j++) {
        rem[j] ^= gfMul(gen[j], factor);
      }
    }
    return rem;
  }

  function encodeQrMatrix(text) {
    const bytes = new TextEncoder().encode(text);
    let version = 1;
    for (; version <= 10; version++) {
      const [total, ecPerBlock, blocks] = QR_SPEC[version];
      const dataCap = total - ecPerBlock * blocks;
      const countBits = version <= 9 ? 8 : 16;
      const neededBits = 4 + countBits + bytes.length * 8;
      if (Math.ceil(neededBits / 8) <= dataCap) break;
    }
    if (version > 10) throw new Error("Payload too long for QR v10");

    const [totalCodewords, ecPerBlock, numBlocks] = QR_SPEC[version];
    const dataCap = totalCodewords - ecPerBlock * numBlocks;

    // Bit buffer
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    };
    pushBits(0b0100, 4); // Byte mode
    pushBits(bytes.length, version <= 9 ? 8 : 16);
    for (const b of bytes) pushBits(b, 8);
    // Terminator + padding
    const maxBits = dataCap * 8;
    for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);
    const padBytes = [0xec, 0x11];
    let padIdx = 0;
    while (bits.length < maxBits) {
      pushBits(padBytes[padIdx % 2], 8);
      padIdx++;
    }

    const dataCodewords = new Uint8Array(dataCap);
    for (let i = 0; i < dataCap; i++) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i * 8 + j];
      dataCodewords[i] = b;
    }

    // Split into blocks and compute ECC
    const shortBlockLen = Math.floor(dataCap / numBlocks);
    const numLongBlocks = dataCap % numBlocks;
    const numShortBlocks = numBlocks - numLongBlocks;
    const blocksData = [];
    const blocksEc = [];
    let offset = 0;
    for (let i = 0; i < numBlocks; i++) {
      const len = shortBlockLen + (i >= numShortBlocks ? 1 : 0);
      const blk = dataCodewords.slice(offset, offset + len);
      offset += len;
      blocksData.push(blk);
      blocksEc.push(rsRemainder(blk, ecPerBlock));
    }

    const finalCodewords = [];
    const maxDataLen = shortBlockLen + (numLongBlocks > 0 ? 1 : 0);
    for (let i = 0; i < maxDataLen; i++) {
      for (let b = 0; b < numBlocks; b++) {
        if (i < blocksData[b].length) finalCodewords.push(blocksData[b][i]);
      }
    }
    for (let i = 0; i < ecPerBlock; i++) {
      for (let b = 0; b < numBlocks; b++) {
        finalCodewords.push(blocksEc[b][i]);
      }
    }

    // Build matrix
    const size = version * 4 + 17;
    const modules = Array.from({ length: size }, () => new Uint8Array(size));
    const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

    const setFunc = (r, c, dark) => {
      if (r >= 0 && r < size && c >= 0 && c < size) {
        modules[r][c] = dark ? 1 : 0;
        isFunc[r][c] = 1;
      }
    };

    const drawFinder = (r0, c0) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = r0 + dr;
          const c = c0 + dc;
          if (r < 0 || r >= size || c < 0 || c >= size) continue;
          const dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
          setFunc(r, c, dist !== 2 && dist !== 4);
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Timing patterns
    for (let i = 0; i < size; i++) {
      if (!isFunc[6][i]) setFunc(6, i, i % 2 === 0);
      if (!isFunc[i][6]) setFunc(i, 6, i % 2 === 0);
    }

    // Alignment patterns
    const pos = ALIGN_POS[version];
    for (let i = 0; i < pos.length; i++) {
      for (let j = 0; j < pos.length; j++) {
        const isCorner =
          (i === 0 && j === 0) ||
          (i === 0 && j === pos.length - 1) ||
          (i === pos.length - 1 && j === 0);
        if (isCorner) continue;
        const cr = pos[i];
        const cc = pos[j];
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dist = Math.max(Math.abs(dr), Math.abs(dc));
            setFunc(cr + dr, cc + dc, dist !== 1);
          }
        }
      }
    }

    // Reserve format info areas
    for (let i = 0; i <= 5; i++) setFunc(8, i, false);
    setFunc(8, 7, false);
    setFunc(8, 8, false);
    setFunc(7, 8, false);
    for (let i = 0; i <= 5; i++) setFunc(i, 8, false);
    for (let i = 0; i < 8; i++) setFunc(8, size - 1 - i, false);
    for (let i = 0; i < 7; i++) setFunc(size - 1 - i, 8, false);
    setFunc(size - 8, 8, true); // Dark module

    // Version info for version >= 7
    if (version >= 7) {
      let rem = version;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      const vBits = (version << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const bit = ((vBits >>> i) & 1) === 1;
        const a = size - 11 + (i % 3);
        const b = Math.floor(i / 3);
        setFunc(a, b, bit);
        setFunc(b, a, bit);
      }
    }

    // Place data bits
    let bitIdx = 0;
    const totalBits = finalCodewords.length * 8;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) {
        for (let j = 0; j < 2; j++) {
          const c = right - j;
          const upward = ((right + 1) & 2) === 0;
          const r = upward ? size - 1 - vert : vert;
          if (!isFunc[r][c] && bitIdx < totalBits) {
            const cw = finalCodewords[bitIdx >>> 3];
            modules[r][c] = (cw >>> (7 - (bitIdx & 7))) & 1;
            bitIdx++;
          }
        }
      }
    }

    // Apply mask pattern 0 ((r + c) % 2 === 0) and write format info (ECC L = 01, mask 0 = 000 -> data = 01000)
    const mask = 0;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!isFunc[r][c] && ((r + c) % 2 === 0)) {
          modules[r][c] ^= 1;
        }
      }
    }

    const fmtData = (0b01 << 3) | mask;
    let fmtRem = fmtData;
    for (let i = 0; i < 10; i++) fmtRem = (fmtRem << 1) ^ ((fmtRem >>> 9) * 0x537);
    const fmtBits = ((fmtData << 10) | fmtRem) ^ 0x5412;

    for (let i = 0; i <= 5; i++) modules[i][8] = (fmtBits >>> i) & 1;
    modules[7][8] = (fmtBits >>> 6) & 1;
    modules[8][8] = (fmtBits >>> 7) & 1;
    modules[8][7] = (fmtBits >>> 8) & 1;
    for (let i = 9; i < 15; i++) modules[8][14 - i] = (fmtBits >>> i) & 1;

    for (let i = 0; i < 8; i++) modules[8][size - 1 - i] = (fmtBits >>> i) & 1;
    for (let i = 8; i < 15; i++) modules[size - 15 + i][8] = (fmtBits >>> i) & 1;
    modules[size - 8][8] = 1;

    return modules;
  }

  function renderQrSvg(text) {
    const matrix = encodeQrMatrix(text);
    const n = matrix.length;
    const quiet = 3;
    const total = n + quiet * 2;
    let d = "";
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (matrix[r][c]) {
          d += `M${c + quiet},${r + quiet}h1v1h-1z`;
        }
      }
    }
    return `<svg viewBox="0 0 ${total} ${total}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#ffffff"/><path d="${d}" fill="#1b365d"/></svg>`;
  }

  // --- UI Helpers ---
  function formatBRL(val) {
    if (typeof val !== "number") return "Valor livre";
    return val.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  }

  async function copyText(text, feedbackEl, msg) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    feedbackEl.textContent = msg;
    setTimeout(() => {
      if (feedbackEl.textContent === msg) feedbackEl.textContent = "";
    }, 3500);
  }

  // --- Main Pix Card ---
  const mainQrBox = document.getElementById("main-qr-box");
  const mainQrCaption = document.getElementById("main-qr-caption");
  const customInput = document.getElementById("custom-amount-input");
  const mainFeedback = document.getElementById("main-copy-feedback");

  function getMainAmount() {
    const raw = parseFloat(String(customInput.value || "").replace(",", "."));
    return Number.isFinite(raw) && raw > 0 ? raw : null;
  }

  function refreshMainQr() {
    const amt = getMainAmount();
    const payload = buildPixPayload(amt);
    mainQrBox.innerHTML = renderQrSvg(payload);
    mainQrCaption.textContent = amt
      ? `QR Code Pix · ${formatBRL(amt)}`
      : "QR Code Pix · Valor livre";
  }

  customInput.addEventListener("input", refreshMainQr);
  refreshMainQr();

  document.getElementById("copy-key-btn").addEventListener("click", () => {
    copyText(PIX_CONFIG.key, mainFeedback, "Chave Pix copiada! Basta colar no app do seu banco.");
  });

  document.getElementById("copy-brcode-btn").addEventListener("click", () => {
    const amt = getMainAmount();
    const payload = buildPixPayload(amt);
    copyText(
      payload,
      mainFeedback,
      amt
        ? `Pix Copia e Cola de ${formatBRL(amt)} copiado!`
        : "Pix Copia e Cola (valor livre) copiado!"
    );
  });

  // --- Gift Cards & Modal ---
  const grid = document.getElementById("gifts-grid");
  const modalBackdrop = document.getElementById("gift-modal");
  const modalIcon = document.getElementById("modal-icon");
  const modalTitle = document.getElementById("modal-title");
  const modalPrice = document.getElementById("modal-price");
  const modalDesc = document.getElementById("modal-desc");
  const modalQrBox = document.getElementById("modal-qr-box");
  const modalFeedback = document.getElementById("modal-copy-feedback");

  let activeGift = null;

  function openGiftModal(gift) {
    activeGift = gift;
    modalIcon.textContent = gift.emoji;
    modalTitle.textContent = gift.title;
    modalPrice.textContent = formatBRL(gift.amount);
    modalDesc.textContent = gift.desc;
    modalFeedback.textContent = "";
    const payload = buildPixPayload(gift.amount);
    modalQrBox.innerHTML = renderQrSvg(payload);
    modalBackdrop.hidden = false;
  }

  function closeGiftModal() {
    modalBackdrop.hidden = true;
    activeGift = null;
  }

  const KANJI_NUMS = ["一", "二", "三", "四", "五", "六", "七", "八"];
  GIFTS.forEach((gift, idx) => {
    const card = document.createElement("article");
    card.className = "gift-card";
    card.innerHTML = `
      <div class="gift-top">
        <div class="gift-emoji" aria-hidden="true">${gift.emoji}</div>
        <span class="gift-kanji" aria-hidden="true">${KANJI_NUMS[idx] || ""}</span>
      </div>
      <h3>${gift.title}</h3>
      <p class="gift-desc">${gift.desc}</p>
      <p class="gift-price">${formatBRL(gift.amount)}</p>
      <button type="button" class="btn btn-primary">Presentear</button>
    `;
    card.querySelector("button").addEventListener("click", () => openGiftModal(gift));
    grid.appendChild(card);
  });

  document.getElementById("modal-close-btn").addEventListener("click", closeGiftModal);
  modalBackdrop.addEventListener("click", (e) => {
    if (e.target === modalBackdrop) closeGiftModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !modalBackdrop.hidden) closeGiftModal();
  });

  document.getElementById("modal-copy-brcode").addEventListener("click", () => {
    if (!activeGift) return;
    const payload = buildPixPayload(activeGift.amount);
    copyText(
      payload,
      modalFeedback,
      activeGift.amount
        ? `Pix Copia e Cola de ${formatBRL(activeGift.amount)} copiado!`
        : "Pix Copia e Cola (valor livre) copiado!"
    );
  });

  document.getElementById("modal-copy-key").addEventListener("click", () => {
    copyText(PIX_CONFIG.key, modalFeedback, "Chave Pix copiada!");
  });
})();
