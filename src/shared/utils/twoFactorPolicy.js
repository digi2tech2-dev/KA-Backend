'use strict';

// Only customer accounts are exempt from mandatory MFA.
// Unknown roles remain protected.
const isRequired = (user) => user?.role !== 'CUSTOMER';
const isRequiredFor = (user) => isRequired(user);

const startLoginChallenge = async (user) => {
    if (!isRequiredFor(user)) {
        throw new Error('MFA challenge is not required for customers.');
    }

    if (!user.isTwoFactorEnabled) {
        user.isTwoFactorEnabled = true;
        await user.save();
    }

    return require('./loginChallenge')(user);
};

module.exports = {
    isRequired,
    isRequiredFor,
    startLoginChallenge
};
