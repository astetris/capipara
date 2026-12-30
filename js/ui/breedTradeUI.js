import { GAME_BALANCE } from '../core/config.js?v=1.3.2';
import { sound } from '../core/sound.js?v=1.3.2';
import { getGenderMeta, getStageLabel, store } from '../core/state.js?v=1.3.2';
import { COAT_VARIETIES, PERSONALITIES, getCatalogItem } from '../world/catalogData.js?v=1.3.2';
import {
  BREED_FEE,
  breedCapybaras,
  getBreedCooldownRemainSec,
  previewBreedingOdds,
} from '../gameplay/breeding.js?v=1.3.2';
import { cafeSim } from '../gameplay/cafeSim.js?v=1.3.2';
import {
  cancelTradeListing,
  claimCompletedTrade,
  createTradeListing,
  executeTrade,
  listTrades,
} from '../firebase/tradeApi.js?v=1.3.2';
import { closeModal, escHtml, openModal, showToast } from './modal.js?v=1.3.2';

function renderGenderBadge(gender) {
  const g = getGenderMeta(gender);
  return `<span class="gender-pill" style="background:${g.bg};color:${g.color};">${g.symbol}</span>`;
}

// ==========================================
// 1. 💕 オス＆メス交配（ブリーディング）モーダル
// ==========================================
export function openBreedingModal({ onBorn } = {}) {
  const state = store.getState();
  const males = state.capybaras.filter((c) => c.gender === 'male');
  const females = state.capybaras.filter((c) => c.gender === 'female');

  let fatherId = males[0]?.id || '';
  let motherId = females[0]?.id || '';
  let babyNameDraft = '';

  const render = () => {
    const s = store.getState();
    const mList = s.capybaras.filter((c) => c.gender === 'male');
    const fList = s.capybaras.filter((c) => c.gender === 'female');
    if (!mList.some((c) => c.id === fatherId)) fatherId = mList[0]?.id || '';
    if (!fList.some((c) => c.id === motherId)) motherId = fList[0]?.id || '';

    const father = mList.find((c) => c.id === fatherId) || null;
    const mother = fList.find((c) => c.id === motherId) || null;
    const odds = father && mother ? previewBreedingOdds(father, mother) : [];
    const fCd = father ? getBreedCooldownRemainSec(father) : 0;
    const mCd = mother ? getBreedCooldownRemainSec(mother) : 0;
    const maxCd = Math.max(fCd, mCd);

    const canBreed =
      Boolean(father && mother) &&
      maxCd === 0 &&
      s.coins >= BREED_FEE &&
      s.capybaras.length < GAME_BALANCE.maxCapybaras;

    const html = `
      <div class="row-between" style="margin-bottom:10px;">
        <span style="font-size:12px;color:var(--brown-mid);font-weight:700;">
          飼育数：${s.capybaras.length} / ${GAME_BALANCE.maxCapybaras} 匹
        </span>
        <span class="price-tag">交配費用：🪙 ${BREED_FEE} C</span>
      </div>

      ${
        !mList.length || !fList.length
          ? `
        <div class="section-box" style="text-align:center;">
          <p style="margin:0 0 8px;font-size:13px;font-weight:800;">
            交配には <b>♂オス</b> と <b>♀メス</b> が1匹ずつ必要です！
          </p>
          <p style="margin:0 0 10px;font-size:12px;color:var(--brown-mid);">
            ショップのお迎え画面で性別を選んでお迎えするか、交換所でペアを探してみよう💕
          </p>
          <button id="btn-breed-go-trade" class="clay-btn btn-accent sm">🔄 オンライン交換所を見る</button>
        </div>
      `
          : `
        <div class="section-box">
          <h3>ペアを選ぶ（♂パパ × ♀ママ）</h3>
          <div style="display:grid;gap:8px;">
            <label style="font-size:12px;font-weight:800;">
              ♂ オス（パパ）
              <select id="sel-breed-father" style="margin-top:4px;">
                ${mList
                  .map((c) => {
                    const coat = getCatalogItem(COAT_VARIETIES, c.coatId);
                    const cd = getBreedCooldownRemainSec(c);
                    return `<option value="${c.id}" ${c.id === fatherId ? 'selected' : ''}>${escHtml(c.name)}（${escHtml(coat.name)} / 第${c.generation || 1}世代${cd > 0 ? `・休憩${cd}s` : ''}）</option>`;
                  })
                  .join('')}
              </select>
            </label>
            <label style="font-size:12px;font-weight:800;">
              ♀ メス（ママ）
              <select id="sel-breed-mother" style="margin-top:4px;">
                ${fList
                  .map((c) => {
                    const coat = getCatalogItem(COAT_VARIETIES, c.coatId);
                    const cd = getBreedCooldownRemainSec(c);
                    return `<option value="${c.id}" ${c.id === motherId ? 'selected' : ''}>${escHtml(c.name)}（${escHtml(coat.name)} / 第${c.generation || 1}世代${cd > 0 ? `・休憩${cd}s` : ''}）</option>`;
                  })
                  .join('')}
              </select>
            </label>
            <input id="inp-baby-name" class="form-input" maxlength="12" value="${escHtml(babyNameDraft)}" placeholder="赤ちゃんの名前（空欄ならおまかせ命名）" />
          </div>
        </div>

        <div class="section-box">
          <h3>✨ 生まれる毛色の予想（第${Math.max(father.generation || 1, mother.generation || 1) + 1}世代）</h3>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            ${odds
              .map(
                (o) => `
              <span class="mini-tag" style="display:inline-flex;align-items:center;gap:5px;padding:4px 9px;background:${o.isMutation ? '#FFE3F1' : '#FFF1D2'};color:${o.isMutation ? '#9C265E' : '#6B4112'};">
                <span style="width:12px;height:12px;border-radius:50%;background:${o.coat.bodyHex};border:1.5px solid ${o.coat.snoutHex};display:inline-block;"></span>
                ${o.isMutation ? '★突然変異 ' : ''}${escHtml(o.coat.name)} (${o.pct}%)
              </span>
            `
              )
              .join('')}
          </div>
          <p style="margin:8px 0 0;font-size:11px;color:var(--brown-soft);">
            ヒント：ミルククリーム×こがねゆず→抹茶クリーム / ココア×ゆきもち白→星空ココア / 高世代ペア→幻のにじいろゆず✨
          </p>
        </div>

        <div style="display:grid;grid-template-columns:1fr auto;gap:8px;">
          <button id="btn-do-breed" class="clay-btn btn-primary" ${canBreed ? '' : 'disabled'}>
            ${maxCd > 0 ? `休憩中 (あと${maxCd}秒)` : `💕 交配して赤ちゃんを迎える (${BREED_FEE} C)`}
          </button>
          <button id="btn-breed-go-trade" class="clay-btn btn-secondary">🔄 交換所</button>
        </div>
      `
      }
    `;

    openModal('💕 カピバラ交配ルーム', html, (body) => {
      body.querySelector('#sel-breed-father')?.addEventListener('change', (e) => {
        fatherId = e.target.value;
        babyNameDraft = body.querySelector('#inp-baby-name')?.value || '';
        render();
      });
      body.querySelector('#sel-breed-mother')?.addEventListener('change', (e) => {
        motherId = e.target.value;
        babyNameDraft = body.querySelector('#inp-baby-name')?.value || '';
        render();
      });
      body.querySelector('#btn-breed-go-trade')?.addEventListener('click', () => {
        openTradeModal();
      });
      body.querySelector('#btn-do-breed')?.addEventListener('click', () => {
        const nameVal = body.querySelector('#inp-baby-name')?.value || '';
        const res = breedCapybaras({ fatherId, motherId, babyName: nameVal });
        showToast(res.message, 4000);
        if (res.ok) {
          sound.playFanfare();
          closeModal();
          onBorn?.(res);
        }
      });
    });
  };

  render();
}

// ==========================================
// 2. 🔄 オンライン交換所モーダル（合言葉交換＋NPCブリーダー対応）
// ==========================================
export function openTradeModal({ onTraded } = {}) {
  let activeTab = 'market'; // 'market' | 'create' | 'mine'
  let passcodeFilter = '';
  let offerCapyId = store.getSelectedCapy()?.id || store.getState().capybaras[0]?.id || '';

  const render = async () => {
    openModal('🔄 オンライン交換所', '<p style="text-align:center;">交換所データを読み込み中...</p>');
    const { myListings, market } = await listTrades({ passcodeFilter });
    const s = store.getState();
    if (!s.capybaras.some((c) => c.id === offerCapyId)) {
      offerCapyId = s.capybaras[0]?.id || '';
    }

    const coatOptions = [
      '<option value="any">希望毛色：どれでもOK</option>',
      ...COAT_VARIETIES.map((c) => `<option value="${c.id}">${escHtml(c.name)}</option>`),
    ].join('');

    let html = `
      <div class="tab-row">
        <button class="tab-chip ${activeTab === 'market' ? 'active' : ''}" data-tr-tab="market">🌐 募集を見る (${market.length})</button>
        <button class="tab-chip ${activeTab === 'create' ? 'active' : ''}" data-tr-tab="create">📤 出品する</button>
        <button class="tab-chip ${activeTab === 'mine' ? 'active' : ''}" data-tr-tab="mine">📦 自分の出品 (${myListings.length})</button>
      </div>
    `;

    if (activeTab === 'market') {
      html += `
        <div class="section-box">
          <div style="display:grid;gap:8px;">
            <div style="display:flex;gap:6px;">
              <input id="tr-pass-filter" class="form-input" maxlength="12" value="${escHtml(passcodeFilter)}" placeholder="フレンド合言葉で検索（空欄で全体表示）" />
              <button id="btn-tr-search" class="clay-btn btn-secondary sm">検索</button>
            </div>
            <label style="font-size:12px;font-weight:800;">
              こちらから交換に出すカピバラ：
              <select id="sel-tr-my-capy" style="margin-top:4px;">
                ${
                  s.capybaras.length === 0
                    ? '<option value="">カピバラがいません</option>'
                    : s.capybaras
                        .map((c) => {
                          const coat = getCatalogItem(COAT_VARIETIES, c.coatId);
                          const g = getGenderMeta(c.gender);
                          return `<option value="${c.id}" ${c.id === offerCapyId ? 'selected' : ''}>${escHtml(c.name)} ${g.symbol}（${escHtml(coat.name)} / ${getStageLabel(c.stage)}）</option>`;
                        })
                        .join('')
                }
              </select>
            </label>
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:8px;">
          ${
            market.length === 0
              ? '<p style="text-align:center;color:var(--brown-mid);">条件に合う募集がまだありません。合言葉を確認するか、自分から出品してみよう！</p>'
              : market
                  .map((item, idx) => {
                    const coat = getCatalogItem(COAT_VARIETIES, item.capy.coatId);
                    const pers = getCatalogItem(PERSONALITIES, item.capy.personalityId);
                    const wantCoat =
                      item.wantCoatId && item.wantCoatId !== 'any'
                        ? getCatalogItem(COAT_VARIETIES, item.wantCoatId).name
                        : 'なんでもOK';
                    const wantGen =
                      item.wantGender === 'male'
                        ? '♂オス希望'
                        : item.wantGender === 'female'
                        ? '♀メス希望'
                        : '性別不問';
                    return `
                      <div class="item-card" style="flex-direction:row;align-items:center;justify-content:space-between;gap:10px;">
                        <div>
                          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                            <span style="width:18px;height:18px;border-radius:50%;background:${coat.bodyHex};border:2px solid ${coat.snoutHex};display:inline-block;"></span>
                            <strong>${escHtml(item.capy.name)}</strong>
                            ${renderGenderBadge(item.capy.gender)}
                            <span class="mini-tag">${escHtml(coat.name)}</span>
                            ${item.isNpc ? '<span class="mini-tag" style="background:#E6F4E4;color:#2E6B27;">ブリーダー公式</span>' : ''}
                          </div>
                          <p style="margin:3px 0 0;">
                            出品者：${escHtml(item.ownerName)} / 性格：${escHtml(pers.name)} / 第${item.capy.generation || 1}世代<br>
                            希望条件：<b>${escHtml(wantCoat)}・${wantGen}</b>
                          </p>
                        </div>
                        <button class="clay-btn btn-primary sm" data-exec-trade="${idx}" ${s.capybaras.length ? '' : 'disabled'}>交換する🔄</button>
                      </div>
                    `;
                  })
                  .join('')
          }
        </div>
      `;
    } else if (activeTab === 'create') {
      html += `
        <div class="section-box">
          <h3>自分のカピバラを交換に出品する</h3>
          <p style="margin:0 0 10px;font-size:12px;color:var(--brown-mid);">
            ※ 出品中は一時的に交換所へお預かりとなります（最低1匹は手元に残す必要があります）。合言葉を入れると友達限定で交換できます！
          </p>
          <div style="display:grid;gap:8px;">
            <select id="sel-list-capy">
              ${s.capybaras
                .map((c) => {
                  const coat = getCatalogItem(COAT_VARIETIES, c.coatId);
                  const g = getGenderMeta(c.gender);
                  return `<option value="${c.id}">${escHtml(c.name)} ${g.symbol}（${escHtml(coat.name)} / 第${c.generation || 1}世代）</option>`;
                })
                .join('')}
            </select>
            <select id="sel-want-coat">${coatOptions}</select>
            <select id="sel-want-gender">
              <option value="any">希望性別：どちらでもOK</option>
              <option value="male">希望性別：♂ オス</option>
              <option value="female">希望性別：♀ メス</option>
            </select>
            <input id="inp-list-pass" class="form-input" maxlength="12" placeholder="合言葉（任意：空欄なら全員に公開）" />
            <button id="btn-submit-listing" class="clay-btn btn-accent" ${s.capybaras.length <= 1 ? 'disabled' : ''}>
              ${s.capybaras.length <= 1 ? '2匹以上になると出品できます' : '📤 交換所へ出品する'}
            </button>
          </div>
        </div>
      `;
    } else {
      html += `
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${
            myListings.length === 0
              ? '<p style="text-align:center;color:var(--brown-mid);">現在出品中のカピバラはいません。</p>'
              : myListings
                  .map((item, idx) => {
                    const coat = getCatalogItem(COAT_VARIETIES, item.capy.coatId);
                    const isDone = item.status === 'completed';
                    return `
                      <div class="item-card" style="flex-direction:row;align-items:center;justify-content:space-between;gap:10px;">
                        <div>
                          <h4>${escHtml(item.capy.name)} ${renderGenderBadge(item.capy.gender)} <span class="mini-tag">${escHtml(coat.name)}</span></h4>
                          <p style="margin:2px 0 0;">
                            ${
                              isDone
                                ? `🎉 <b>${escHtml(item.partnerName)}</b>さんと交換成立！『${escHtml(item.receivedCapy?.name || 'カピバラ')}』が届いています`
                                : `募集中 ${item.passcode ? `（合言葉：${escHtml(item.passcode)}）` : '（公開中）'}`
                            }
                          </p>
                        </div>
                        ${
                          isDone
                            ? `<button class="clay-btn btn-primary sm" data-claim-trade="${idx}">受け取る🎁</button>`
                            : `<button class="clay-btn btn-secondary sm" data-cancel-trade="${idx}">取り消す</button>`
                        }
                      </div>
                    `;
                  })
                  .join('')
          }
        </div>
      `;
    }

    openModal('🔄 オンライン交換所', html, (body) => {
      body.querySelectorAll('[data-tr-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          sound.playPop();
          activeTab = btn.dataset.trTab;
          render();
        });
      });

      body.querySelector('#btn-tr-search')?.addEventListener('click', () => {
        passcodeFilter = body.querySelector('#tr-pass-filter')?.value || '';
        render();
      });

      body.querySelector('#sel-tr-my-capy')?.addEventListener('change', (e) => {
        offerCapyId = e.target.value;
      });

      body.querySelectorAll('[data-exec-trade]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const item = market[Number(btn.dataset.execTrade)];
          const res = await executeTrade(item, offerCapyId);
          showToast(res.message, 3800);
          if (res.ok) {
            sound.playFanfare();
            closeModal();
            onTraded?.(res.incoming);
          }
        });
      });

      body.querySelector('#btn-submit-listing')?.addEventListener('click', async () => {
        const res = await createTradeListing({
          capyId: body.querySelector('#sel-list-capy')?.value,
          wantCoatId: body.querySelector('#sel-want-coat')?.value || 'any',
          wantGender: body.querySelector('#sel-want-gender')?.value || 'any',
          passcode: body.querySelector('#inp-list-pass')?.value || '',
        });
        showToast(res.message, 3600);
        if (res.ok) {
          sound.playPop();
          activeTab = 'mine';
          render();
        }
      });

      body.querySelectorAll('[data-claim-trade]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const item = myListings[Number(btn.dataset.claimTrade)];
          const res = await claimCompletedTrade(item);
          showToast(res.message, 3800);
          if (res.ok) {
            sound.playFanfare();
            render();
          }
        });
      });

      body.querySelectorAll('[data-cancel-trade]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const item = myListings[Number(btn.dataset.cancelTrade)];
          const res = await cancelTradeListing(item);
          showToast(res.message);
          if (res.ok) {
            sound.playPop();
            render();
          }
        });
      });
    });
  };

  render();
}

// ==========================================
// 3. 💌 カフェのお客さんからの購入（譲渡）オファーモーダル
// ==========================================
export function openCafeOfferModal(offer = cafeSim.getPendingOffer(), { onResolved } = {}) {
  if (!offer) {
    showToast('現在届いている購入オファーはありません。');
    return;
  }

  const coat = getCatalogItem(COAT_VARIETIES, offer.coatId);
  const remainSec = Math.max(0, Math.ceil((offer.expiresAt - Date.now()) / 1000));

  const html = `
    <div class="section-box" style="background:#FFF5E3;border-color:#E8B14A;">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
        <span style="font-size:28px;">${offer.guestProfile.emoji}</span>
        <div>
          <strong>${escHtml(offer.guestProfile.name)} さんからの提案！</strong>
          <div style="font-size:11px;color:var(--brown-soft);">のこり検討時間：約 ${remainSec} 秒</div>
        </div>
      </div>
      <p style="margin:0;font-size:13px;line-height:1.6;color:var(--brown-dark);background:#FFF;padding:10px 12px;border-radius:12px;">
        「${escHtml(offer.message)}」
      </p>
    </div>

    <div class="section-box">
      <div class="row-between">
        <div style="display:flex;align-items:center;gap:8px;">
          <span style="width:24px;height:24px;border-radius:50%;background:${coat.bodyHex};border:2px solid ${coat.snoutHex};display:inline-block;"></span>
          <div>
            <strong>${escHtml(offer.capyName)}</strong> ${renderGenderBadge(offer.gender)}
            <div style="font-size:11px;color:var(--brown-mid);">${escHtml(coat.name)} / ${getStageLabel(offer.stage)} / 第${offer.generation}世代</div>
          </div>
        </div>
        <div style="text-align:right;">
          <small style="display:block;font-size:10px;color:var(--brown-soft);">提示お迎え額</small>
          <strong style="font-size:18px;color:#B46809;">🪙 ${offer.offerPrice.toLocaleString()} C</strong>
        </div>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
      <button id="btn-offer-accept" class="clay-btn btn-primary">
        💌 送り出す (+${offer.offerPrice.toLocaleString()} C)
      </button>
      <button id="btn-offer-decline" class="clay-btn btn-secondary">
        🧡 断る (ずっと一緒！)
      </button>
    </div>
  `;

  openModal('💌 お客さんからのお迎え提案', html, (body) => {
    body.querySelector('#btn-offer-accept')?.addEventListener('click', () => {
      const res = cafeSim.acceptPurchaseOffer();
      showToast(res.message, 4200);
      if (res.ok) sound.playFanfare();
      closeModal();
      onResolved?.(res);
    });
    body.querySelector('#btn-offer-decline')?.addEventListener('click', () => {
      const res = cafeSim.declinePurchaseOffer();
      showToast(res.message, 3200);
      if (res.ok) sound.playPet();
      closeModal();
      onResolved?.(res);
    });
  });
}
