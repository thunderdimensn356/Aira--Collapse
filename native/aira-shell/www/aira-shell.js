module.exports = {
    stream: function (command, cwd, success, error) {
        cordova.exec(success, error, "AiraShell", "stream", [command, cwd || ""]);
    },
    input: function (data) {
        cordova.exec(null, null, "AiraShell", "input", [data]);
    },
    resize: function (cols, rows) {
        cordova.exec(null, null, "AiraShell", "resize", [cols, rows]);
    },
    ballListen: function (heard) {
        cordova.exec(heard, null, "AiraShell", "ballListen", []);
    },
    ballAnswer: function (text, done) {
        cordova.exec(null, null, "AiraShell", "ballAnswer", [text, done]);
    },
    stop: function () {
        cordova.exec(null, null, "AiraShell", "stop", []);
    },
    exec: function (command, cwd, success, error) {
        cordova.exec(success, error, "AiraShell", "exec", [command, cwd || ""]);
    }
};
