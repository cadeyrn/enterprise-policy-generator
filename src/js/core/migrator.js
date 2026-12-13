'use strict';

class Migrator {
  /**
   * Storage migrations keyed by the previous storage version.
   *
   * @type {object}
   */
  static #migrations = {
    1: storage => {
      for (const configuration of storage.configurations) {
        Migrator.#removeConflictingDownloadDirectory(configuration);
      }
    },
    2: storage => {
      for (const configuration of storage.configurations) {
        Migrator.#migrateAIControls(configuration.configuration);
      }
    }
  };

  /**
   * The current storage version after all known migrations have been applied.
   *
   * @returns {number} the current storage version
   */
  static get storageVersion () {
    return Math.max(0, ...Object.keys(Migrator.#migrations).map(Number)) + 1;
  }

  /**
   * Migrate a single imported configuration before it is saved.
   *
   * @param {object} configuration - the configuration to migrate
   *
   * @returns {void}
   */
  static migrateConfiguration (configuration) {
    const storage = {
      configurations: [configuration],
      version: configuration.version ?? 1
    };

    Migrator.#migrateStorage(storage);
    Migrator.#updateConfigurationVersions(storage);
  }

  /**
   * Executes migrations on extension updates.
   *
   * @returns {Promise<void>}
   */
  static async migrate () {
    const storage = await browser.storage.local.get({ configurations: [], version: 1 });
    const originalVersion = storage.version;

    Migrator.#migrateStorage(storage);
    const configurationsWereUpdated = Migrator.#updateConfigurationVersions(storage);

    if (storage.version !== originalVersion || configurationsWereUpdated) {
      await browser.storage.local.set({
        configurations: storage.configurations,
        version: storage.version
      });
    }
  }

  /**
   * Executes all migrations starting from the given storage version.
   *
   * @param {object} storage - the storage data to migrate
   *
   * @returns {void}
   */
  static #migrateStorage (storage) {
    let migration = Migrator.#migrations[storage.version];

    while (typeof migration === 'function') {
      // migrations must run sequentially because each version builds on the previous one
      migration(storage);
      storage.version++;
      migration = Migrator.#migrations[storage.version];
    }
  }

  /**
   * Assigns the current storage version to configurations that do not have their own version yet.
   *
   * @param {object} storage - the storage data
   *
   * @returns {boolean} whether a configuration was updated
   */
  static #updateConfigurationVersions (storage) {
    let updated = false;

    for (const configuration of storage.configurations) {
      if (!configuration.version || configuration.version < storage.version) {
        configuration.version = storage.version;
        updated = true;
      }
    }

    return updated;
  }

  /**
   * Converts retired AI policy fields in a saved form.
   *
   * @param {object} form - the saved form state
   *
   * @returns {void}
   */
  static #migrateAIControls (form) {
    const checkboxes = form?.checkboxes ?? {};
    const selects = form?.selects ?? {};
    const existing = checkboxes.AIControls;

    const setFeature = (name, value, locked) => {
      if (value === 'true' || value === 'false') {
        checkboxes.AIControls = true;
        selects[`AIControls_${name}_Value_select`] = value === 'true' ? 'available' : 'blocked';
        if (locked) {
          checkboxes[`AIControls_${name}_Locked`] = true;
        }
      }
    };

    const hasFeature = name => ['available', 'blocked'].includes(selects[`AIControls_${name}_Value_select`]) ||
      checkboxes[`AIControls_${name}_Locked`];

    if (checkboxes.TranslateEnabled && !(existing && (hasFeature('Default') || hasFeature('Translations')))) {
      setFeature('Translations', selects.TranslateEnabled_select, true);
    }

    if (checkboxes.GenerativeAI && !existing) {
      const fallback = selects.GenerativeAI_Enabled_select;
      setFeature('SmartWindow', fallback, checkboxes.GenerativeAI_Locked);
      for (const [name, feature] of Object.entries({
        Chatbot: 'SidebarChatbot',
        LinkPreviews: 'LinkPreviewKeyPoints',
        TabGroups: 'SmartTabGroups'
      })) {
        const override = selects[`GenerativeAI_${name}_select`];
        const value = ['true', 'false'].includes(override) ? override : fallback;
        setFeature(feature, value, checkboxes.GenerativeAI_Locked);
      }
    }

    delete checkboxes.TranslateEnabled;
    delete checkboxes.GenerativeAI;
    delete checkboxes.GenerativeAI_Locked;
    delete selects.TranslateEnabled_select;
    for (const name of ['Enabled', 'Chatbot', 'LinkPreviews', 'TabGroups']) {
      delete selects[`GenerativeAI_${name}_select`];
    }
  }

  /**
   * Removes DownloadDirectory if DefaultDownloadDirectory is also set in an old configuration.
   *
   * @param {object} configuration - the configuration to migrate
   *
   * @returns {void}
   */
  static #removeConflictingDownloadDirectory (configuration) {
    if (
      configuration.configuration?.inputs?.DefaultDownloadDirectory_input &&
      configuration.configuration?.inputs?.DownloadDirectory_input
    ) {
      delete configuration.configuration.inputs.DownloadDirectory_input;

      if (configuration.configuration.checkboxes) {
        delete configuration.configuration.checkboxes.DownloadDirectory;
      }
    }
  }
}
