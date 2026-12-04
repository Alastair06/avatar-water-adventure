/**
 * 家长控制台（两位数乘法门禁 + 进度对齐滑块 + 难度与护眼管理 + 存档迁移）
 */
import { storage } from '../core/storage.js';
import { recorderDB } from '../core/recorder-db.js';
import { audioEngine } from '../core/audio-engine.js';

export function openParentConsole({ modalBackdrop, modalCard, onStateChanged }) {
  const a = 11 + Math.floor(Math.random() * 8);
  const b = 3 + Math.floor(Math.random() * 6);
  const ans = a * b;

  const showGate = () => {
    modalBackdrop.classList.remove('hidden');
    modalCard.innerHTML = `
      <h3 style="margin:0 0 10px;">⚙ 家长控制台 · 安全确认</h3>
      <p style="color:var(--text-muted);">为防止小朋友误点改乱学习进度，请先输入正确答案：</p>
      <div style="font-size:1.5rem;font-weight:800;margin:12px 0;">${a} × ${b} = ?</div>
      <input id="parent-gate-input" class="spell-input-box" type="number" placeholder="输入乘积..." />
      <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:16px;">
        <button id="btn-gate-cancel" class="btn btn-soft">取消</button>
        <button id="btn-gate-ok" class="btn btn-primary">进入设置</button>
      </div>
      <p id="gate-err" style="color:#DC2626;margin:8px 0 0;min-height:20px;"></p>
    `;
    modalCard.querySelector('#btn-gate-cancel').onclick = () => modalBackdrop.classList.add('hidden');
    const submit = () => {
      const val = parseInt(modalCard.querySelector('#parent-gate-input').value, 10);
      if (val === ans) showSettings();
      else modalCard.querySelector('#gate-err').textContent = '答案不对哦，请再算一下～';
    };
    modalCard.querySelector('#btn-gate-ok').onclick = submit;
    modalCard.querySelector('#parent-gate-input').onkeydown = (e) => {
      if (e.key === 'Enter') submit();
    };
  };

  const showSettings = () => {
    const st = storage.state;
    modalCard.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <h3 style="margin:0;">⚙ 家长设置与教学进度对齐</h3>
        <button id="btn-parent-close" class="btn btn-soft btn-sm">关闭</button>
      </div>

      <div style="display:grid;gap:14px;">
        <div>
          <label><strong>小小神通昵称：</strong></label>
          <input id="p-name" type="text" value="${st.playerName}" style="padding:8px 12px;border-radius:8px;border:1px solid #CBD5E1;width:180px;" />
        </div>

        <div>
          <label><strong>📌 动画集数进度对齐（当前已解锁至第 <span id="p-ep-val">${st.unlockedEpisodeMax}</span> 集）：</strong></label><br/>
          <input id="p-ep-slider" type="range" min="1" max="20" value="${st.unlockedEpisodeMax}" style="width:100%;margin-top:6px;" />
          <small style="color:var(--text-muted);">拖动滑块即可直接对齐孩子在动画中看到的集数进度。</small>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div>
            <label><strong>默认寻宝难度：</strong></label>
            <select id="p-diff" class="btn btn-soft btn-sm" style="width:100%;">
              <option value="explore" ${st.difficulty === 'explore' ? 'selected' : ''}>🌱 探索档</option>
              <option value="adventure" ${st.difficulty === 'adventure' ? 'selected' : ''}>🧭 冒险档</option>
              <option value="master" ${st.difficulty === 'master' ? 'selected' : ''}>⚡ 大师档</option>
            </select>
          </div>
          <div>
            <label><strong>护眼小憩提醒：</strong></label>
            <select id="p-eyecare" class="btn btn-soft btn-sm" style="width:100%;">
              <option value="10" ${st.parentSettings.eyeCareIntervalMin === 10 ? 'selected' : ''}>每 10 分钟</option>
              <option value="15" ${st.parentSettings.eyeCareIntervalMin === 15 ? 'selected' : ''}>每 15 分钟</option>
              <option value="20" ${st.parentSettings.eyeCareIntervalMin === 20 ? 'selected' : ''}>每 20 分钟</option>
              <option value="0" ${st.parentSettings.eyeCareIntervalMin === 0 ? 'selected' : ''}>关闭提醒</option>
            </select>
          </div>
        </div>

        <div style="display:flex;gap:14px;flex-wrap:wrap;">
          <label><input id="p-free-jump" type="checkbox" ${st.parentSettings.allowFreeEpisodeJump ? 'checked' : ''} /> 全季 20 集自由选关</label>
          <label><input id="p-bgm" type="checkbox" ${st.parentSettings.bgmEnabled ? 'checked' : ''} /> 开启背景民族音乐</label>
        </div>

        <div style="border-top:1px solid #E2E8F0;padding-top:12px;display:flex;gap:10px;flex-wrap:wrap;">
          <button id="btn-export-save" class="btn btn-soft btn-sm">📤 导出存档 JSON</button>
          <button id="btn-clear-voice" class="btn btn-soft btn-sm">🗑 清空本地配音缓存</button>
        </div>
        <textarea id="p-save-io" rows="3" placeholder="导出或粘贴存档 JSON 字符串..." style="width:100%;border-radius:10px;border:1px solid #CBD5E1;padding:8px;font-size:0.8rem;"></textarea>
        <div style="display:flex;justify-content:space-between;gap:10px;">
          <button id="btn-import-save" class="btn btn-soft btn-sm">📥 导入覆盖存档</button>
          <button id="btn-parent-save" class="btn btn-primary">💾 保存并生效</button>
        </div>
      </div>
    `;

    const slider = modalCard.querySelector('#p-ep-slider');
    const epVal = modalCard.querySelector('#p-ep-val');
    slider.oninput = () => { epVal.textContent = slider.value; };

    modalCard.querySelector('#btn-parent-close').onclick = () => modalBackdrop.classList.add('hidden');
    modalCard.querySelector('#btn-export-save').onclick = () => {
      modalCard.querySelector('#p-save-io').value = storage.exportJSON();
    };
    modalCard.querySelector('#btn-import-save').onclick = () => {
      try {
        storage.importJSON(modalCard.querySelector('#p-save-io').value);
        onStateChanged();
        modalBackdrop.classList.add('hidden');
      } catch (e) {
        alert('存档格式有误：' + e.message);
      }
    };
    modalCard.querySelector('#btn-clear-voice').onclick = async () => {
      await recorderDB.clearAll();
      alert('已清理全部本地录音缓存');
    };
    modalCard.querySelector('#btn-parent-save').onclick = () => {
      st.playerName = modalCard.querySelector('#p-name').value.trim() || '小小神通';
      st.unlockedEpisodeMax = parseInt(slider.value, 10);
      st.difficulty = modalCard.querySelector('#p-diff').value;
      st.parentSettings.eyeCareIntervalMin = parseInt(modalCard.querySelector('#p-eyecare').value, 10);
      st.parentSettings.allowFreeEpisodeJump = modalCard.querySelector('#p-free-jump').checked;
      st.parentSettings.bgmEnabled = modalCard.querySelector('#p-bgm').checked;
      storage.save();
      if (!st.parentSettings.bgmEnabled) audioEngine.stopBgm();
      onStateChanged();
      modalBackdrop.classList.add('hidden');
    };
  };

  showGate();
}
