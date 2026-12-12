(function (root) {
  var DEFAULT_RULE = {
    tiers: [
      { maxPrice: 9999, mode: 'multiply', value: 3 },
      { maxPrice: 500000, mode: 'multiply', value: 2 },
      { maxPrice: null, mode: 'add', value: 500000 }
    ],
    roundingStep: 5000,
    roundingAdjustment: 1
  };

  function cloneDefault() {
    return {
      tiers: DEFAULT_RULE.tiers.map(function (tier) {
        return { maxPrice: tier.maxPrice, mode: tier.mode, value: tier.value };
      }),
      roundingStep: DEFAULT_RULE.roundingStep,
      roundingAdjustment: DEFAULT_RULE.roundingAdjustment
    };
  }

  function validate(rule) {
    if (!rule || !Array.isArray(rule.tiers) || rule.tiers.length < 1) {
      return 'Minimal harus ada satu rentang harga';
    }

    var previousMax = 0;
    for (var i = 0; i < rule.tiers.length; i++) {
      var tier = rule.tiers[i];
      var isLast = i === rule.tiers.length - 1;
      if (!tier) return 'Setiap rentang harga harus memiliki aturan';
      if ((tier.mode !== 'multiply' && tier.mode !== 'add') ||
          !Number.isFinite(tier.value) || tier.value < 0) {
        return 'Pilih rumus Kali atau Tambah dan masukkan nilai yang valid';
      }
      if (isLast) {
        if (tier.maxPrice !== null) return 'Rentang harga terakhir harus tanpa batas atas';
      } else {
        if (!Number.isSafeInteger(tier.maxPrice) || tier.maxPrice <= previousMax) {
          return 'Batas harga harus berupa bilangan bulat dan meningkat';
        }
        previousMax = tier.maxPrice;
      }
    }
    if (!Number.isInteger(rule.roundingStep) || rule.roundingStep < 1) {
      return 'Kelipatan pembulatan harus berupa bilangan bulat di atas 0';
    }
    if (!Number.isInteger(rule.roundingAdjustment) || rule.roundingAdjustment < 0 ||
        rule.roundingAdjustment >= rule.roundingStep) {
      return 'Pengurang pembulatan harus lebih kecil dari kelipatan pembulatan';
    }
    return '';
  }

  function normalize(rule) {
    if (validate(rule)) return cloneDefault();
    return {
      tiers: rule.tiers.map(function (tier) {
        return { maxPrice: tier.maxPrice, mode: tier.mode, value: tier.value };
      }),
      roundingStep: rule.roundingStep,
      roundingAdjustment: rule.roundingAdjustment
    };
  }

  function calculate(rawPrice, rule) {
    if (!rawPrice || rawPrice <= 0) return 0;
    var settings = normalize(rule);
    var tier = settings.tiers[settings.tiers.length - 1];
    for (var i = 0; i < settings.tiers.length - 1; i++) {
      if (rawPrice <= settings.tiers[i].maxPrice) {
        tier = settings.tiers[i];
        break;
      }
    }

    var base = tier.mode === 'multiply' ? rawPrice * tier.value : rawPrice + tier.value;
    return Math.ceil(base / settings.roundingStep) * settings.roundingStep -
      settings.roundingAdjustment;
  }

  root.JknPriceRule = {
    storageKey: 'jkn_price_rule',
    defaults: cloneDefault,
    validate: validate,
    normalize: normalize,
    calculate: calculate
  };
})(window);
