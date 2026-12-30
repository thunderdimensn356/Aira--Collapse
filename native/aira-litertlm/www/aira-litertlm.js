var AiraLiteRTLM = {

    selectModel: function (success, error) {
        cordova.exec(
            success,
            error,
            'AiraLiteRTLM',
            'selectModel',
            []
        );
    },

    initialize: function (success, error) {
        cordova.exec(
            success,
            error,
            'AiraLiteRTLM',
            'initialize',
            []
        );
    },

    sendMessage: function (message, success, error) {
        if (typeof message !== 'string' || !message.trim()) {
            if (error) error('Message cannot be empty.');
            return;
        }

        cordova.exec(
            success,
            error,
            'AiraLiteRTLM',
            'sendMessage',
            [message]
        );
    },

    reset: function (success, error) {
        cordova.exec(success, error, 'AiraLiteRTLM', 'reset', []);
    },

    cancelGeneration: function (success, error) {
        cordova.exec(
            success,
            error,
            'AiraLiteRTLM',
            'cancelGeneration',
            []
        );
    },

    unload: function (success, error) {
        cordova.exec(
            success,
            error,
            'AiraLiteRTLM',
            'unload',
            []
        );
    }
};

module.exports = AiraLiteRTLM;
