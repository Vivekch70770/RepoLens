const path = require("path");
module.exports.clsx = function clsx(...parts) { return parts.filter(Boolean).join(" ") + path.sep.length; };
