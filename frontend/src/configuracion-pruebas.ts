import { configure } from '@testing-library/react'

// findBy*/waitFor esperan 1 s por defecto, poco para un servidor de CI con carga.
configure({ asyncUtilTimeout: 10_000 })
