/* Supplementary Chinese labels in the project presentation layer.
 * noVNC modules, settings, field values and connection behavior are untouched. */
(function () {
    'use strict';
    var language = new URLSearchParams(location.search).get('l') || navigator.language;
    if (!/^zh(?:[-_]|$)/i.test(language)) return;
    var labels = {
    "Quality:": "画质：",
    "Compression level:": "压缩级别：",
    "Show Dot when No Cursor": "无光标时显示圆点",
    "Version:": "版本：",
    "Server identity": "服务器身份",
    "The server has provided the following identifying information:": "服务器提供了以下身份信息：",
    "Fingerprint:": "指纹：",
    "Please verify that the information is correct and press \"Approve\". Otherwise press \"Reject\".": "请确认这些信息正确后点击“允许”，否则请点击“拒绝”。",
    "Credentials": "登录凭据",
    "Username:": "用户名：",
    "Approve": "允许",
    "Reject": "拒绝",
    "Send Credentials": "发送凭据"
};
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    var node;
    while ((node = walker.nextNode())) {
        if (node.parentElement.closest('script,style,textarea,[contenteditable]')) continue;
        var label = node.nodeValue.trim();
        if (Object.prototype.hasOwnProperty.call(labels, label)) node.nodeValue = node.nodeValue.replace(label, labels[label]);
    }
    document.querySelectorAll('input[type="button"],input[type="submit"]').forEach(function (input) {
        if (Object.prototype.hasOwnProperty.call(labels, input.value)) input.value = labels[input.value];
    });
}());
