/* MeshCentral appearance preferences. Presentation only; no server or session calls. */
(function () {
    'use strict';

    var root = document.documentElement;
    var script = document.currentScript;
    var storageKey = 'meshcentral.appearance.v1';
    var themes = ['cloud', 'grove', 'midnight', 'classic'];
    var selected = 'cloud';
    var applied = false;
    var radios = [];
    var page = script ? script.getAttribute('data-mc-page') : '';
    if (page) root.setAttribute('data-mc-page', page);

    function normalize(value) { return themes.indexOf(value) >= 0 ? value : 'cloud'; }
    function apply(value) {
        var refreshLayout = applied;
        applied = true;
        selected = normalize(value);
        if (selected === 'classic') root.removeAttribute('data-mc-appearance');
        else root.setAttribute('data-mc-appearance', selected);
        // Card heights can change. Let the existing scroll renderer fill the new
        // visible area after layout, without changing device data or selection.
        if (!refreshLayout) return;
        window.requestAnimationFrame(function () {
            var list = document.getElementById('xdevices');
            if (list && list.clientHeight > 0) list.dispatchEvent(new Event('scroll'));
        });
    }

    try { selected = normalize(window.localStorage.getItem(storageKey)); } catch (ignore) { }
    apply(selected);
    window.addEventListener('storage', function (event) {
        if (event.key !== storageKey && event.key !== null) return;
        apply(event.newValue);
        radios.forEach(function (radio) { radio.checked = radio.value === selected; });
    });

    function mount() {
        // Translate third-party widget labels through their public presentation
        // options. Keep date formats, values, limits and event callbacks intact.
        var language = new URLSearchParams(window.location.search).get('lang') || document.documentElement.lang;
        if (/^zh(?:[-_]|$)/i.test(language)) {
            if (window.flatpickr && window.flatpickr.localize) window.flatpickr.localize({
                weekdays: { shorthand: ['日','一','二','三','四','五','六'], longhand: ['星期日','星期一','星期二','星期三','星期四','星期五','星期六'] },
                months: { shorthand: ['一月','二月','三月','四月','五月','六月','七月','八月','九月','十月','十一月','十二月'], longhand: ['一月','二月','三月','四月','五月','六月','七月','八月','九月','十月','十一月','十二月'] },
                yearAriaLabel: '年份', monthAriaLabel: '月份', hourAriaLabel: '小时', minuteAriaLabel: '分钟', scrollTitle: '滚动调整', toggleTitle: '点击切换'
            });
            if (window.jQuery && window.jQuery.fn.select2) window.jQuery.fn.select2.defaults.set('language', {
                errorLoading: function () { return '无法加载结果'; },
                inputTooLong: function (args) { return '请减少 ' + (args.input.length - args.maximum) + ' 个字符'; },
                inputTooShort: function (args) { return '请再输入 ' + (args.minimum - args.input.length) + ' 个字符'; },
                loadingMore: function () { return '正在加载更多结果…'; },
                maximumSelected: function (args) { return '最多可选择 ' + args.maximum + ' 项'; },
                noResults: function () { return '没有匹配的结果'; },
                searching: function () { return '正在搜索…'; },
                removeAllItems: function () { return '清除所有选项'; }
            });
            document.querySelectorAll('a[href$="MeshServerRootCert.cer"]').forEach(function (link) {
                if (link.textContent.trim() === 'Root Certificate') { link.textContent = '根证书'; link.title = '下载此服务器的根证书'; }
            });
        }
        // Embedded remote sessions inherit the palette without covering their controls.
        if (window.self !== window.top || ['ssh', 'mstsc', 'xterm', 'player', 'sharing', 'sharing-mobile', 'messenger', 'commander', 'novnc'].indexOf(page) >= 0 || document.getElementById('mc-appearance-launcher')) return;
        var copy = {
            title: '外观', intro: '选择适合你的工作空间', close: '关闭外观设置',
            note: '立即生效，仅保存在此浏览器。', saved: '外观已保存',
            unavailable: '外观已应用；此浏览器无法保存偏好。',
            names: ['云白', '雾松', '深空', '原始界面'],
            descriptions: ['明亮留白 · 靛蓝点缀', '柔和暖灰 · 松绿点缀', '深色石墨 · 清晰专注', '使用原有主题与夜间模式']
        };
        var launcher = document.createElement('button');
        launcher.id = 'mc-appearance-launcher';
        launcher.className = 'mc-appearance-launcher';
        launcher.type = 'button';
        launcher.setAttribute('aria-haspopup', 'dialog');
        launcher.setAttribute('aria-controls', 'mc-appearance-dialog');
        launcher.setAttribute('aria-expanded', 'false');
        launcher.innerHTML = '<span class="mc-appearance-mark" aria-hidden="true"></span>';
        launcher.appendChild(document.createTextNode(copy.title));

        var dialog = document.createElement('dialog');
        dialog.id = 'mc-appearance-dialog';
        dialog.className = 'mc-appearance-dialog';
        dialog.setAttribute('aria-labelledby', 'mc-appearance-title');
        var header = document.createElement('div');
        header.className = 'mc-appearance-header';
        var heading = document.createElement('h2');
        heading.id = 'mc-appearance-title';
        heading.textContent = copy.title;
        var close = document.createElement('button');
        close.type = 'button';
        close.className = 'mc-appearance-close';
        close.setAttribute('aria-label', copy.close);
        close.textContent = '\u00d7';
        header.appendChild(heading);
        header.appendChild(close);
        dialog.appendChild(header);
        var intro = document.createElement('p');
        intro.className = 'mc-appearance-intro';
        intro.textContent = copy.intro;
        dialog.appendChild(intro);
        var choices = document.createElement('fieldset');
        choices.className = 'mc-appearance-choices';
        var legend = document.createElement('legend');
        legend.className = 'mc-appearance-sr-only';
        legend.textContent = copy.title;
        choices.appendChild(legend);
        themes.forEach(function (theme, index) {
            var label = document.createElement('label');
            label.className = 'mc-appearance-choice';
            var radio = document.createElement('input');
            radio.type = 'radio';
            radio.name = 'mc-appearance-choice';
            radio.value = theme;
            radio.checked = selected === theme;
            var preview = document.createElement('span');
            preview.className = 'mc-appearance-preview mc-preview-' + theme;
            preview.setAttribute('aria-hidden', 'true');
            preview.innerHTML = '<span class="mc-preview-sidebar"></span><span class="mc-preview-content"><i></i><i></i><i></i></span>';
            var name = document.createElement('strong');
            name.textContent = copy.names[index];
            var description = document.createElement('small');
            description.textContent = copy.descriptions[index];
            label.appendChild(radio);
            label.appendChild(preview);
            label.appendChild(name);
            label.appendChild(description);
            choices.appendChild(label);
            radios.push(radio);
            radio.addEventListener('change', function () {
                apply(radio.value);
                status.textContent = copy.saved;
                try { window.localStorage.setItem(storageKey, selected); }
                catch (ignore) { status.textContent = copy.unavailable; }
            });
        });
        dialog.appendChild(choices);
        var note = document.createElement('p');
        note.className = 'mc-appearance-note';
        note.textContent = copy.note;
        dialog.appendChild(note);
        var status = document.createElement('p');
        status.className = 'mc-appearance-status';
        status.setAttribute('role', 'status');
        dialog.appendChild(status);
        document.body.appendChild(launcher);
        document.body.appendChild(dialog);
        launcher.addEventListener('click', function (event) {
            event.stopPropagation();
            if (typeof dialog.showModal !== 'function') return;
            status.textContent = '';
            dialog.showModal();
            launcher.setAttribute('aria-expanded', 'true');
            radios[themes.indexOf(selected)].focus();
        });
        close.addEventListener('click', function () { dialog.close(); });
        dialog.addEventListener('close', function () {
            launcher.setAttribute('aria-expanded', 'false');
            launcher.focus();
        });
        dialog.addEventListener('click', function (event) {
            event.stopPropagation();
            var bounds = dialog.getBoundingClientRect();
            if (event.target === dialog && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom)) dialog.close();
        });
        // Keep legacy page shortcuts and click-to-focus handlers outside this dialog.
        dialog.addEventListener('keydown', function (event) { event.stopPropagation(); });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
    else mount();
})();
