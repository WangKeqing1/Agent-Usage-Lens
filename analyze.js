const {
  DEFAULT_OUTPUT_PATH,
  DEFAULT_SESSIONS_DIR,
  main,
  parseArgs
} = require('./src/cli');

const {
  collectEventsFromDirectory,
  collectEventsFromFile,
  findJsonlFiles,
  parseTokenCountLine
} = require('./src/adapters/codex');

const {
  COST_PER_1M_INPUT,
  COST_PER_1M_OUTPUT,
  buildReportData,
  serializeReportData,
  summarizeEvents
} = require('./src/report-data');

if (require.main === module) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = {
  COST_PER_1M_INPUT,
  COST_PER_1M_OUTPUT,
  DEFAULT_OUTPUT_PATH,
  DEFAULT_SESSIONS_DIR,
  buildReportData,
  collectEventsFromDirectory,
  collectEventsFromFile,
  findJsonlFiles,
  main,
  parseArgs,
  parseTokenCountLine,
  serializeReportData,
  summarizeEvents
};
